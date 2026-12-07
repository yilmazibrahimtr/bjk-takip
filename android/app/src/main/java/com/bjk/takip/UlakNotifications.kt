package com.bjk.takip

import android.app.Activity
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/** It only accepts new, visible notifications for the enabled sources in this Android user profile. */
internal class UlakNotifications : NotificationListenerService() {
    private val work = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val store by lazy { UlakStore(applicationContext) }
    @Volatile private var connectedAt = 0L

    override fun onListenerConnected() {
        super.onListenerConnected()
        connectedAt = System.currentTimeMillis()
        current = this
        work.launch {
            store.purge()
            WorkManager.getInstance(applicationContext).enqueueUniquePeriodicWork("ulak-retention",
                ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<UlakRetentionWorker>(6, TimeUnit.HOURS).build())
        }
        UlakStore.notificationAvailabilityChanged()
    }

    override fun onListenerDisconnected() {
        disconnect()
        super.onListenerDisconnected()
    }

    override fun onDestroy() {
        disconnect()
        work.cancel()
        super.onDestroy()
    }

    private fun disconnect() {
        connectedAt = 0L
        if (current === this) {
            current = null
            UlakStore.notificationAvailabilityChanged()
        }
    }

    override fun onNotificationPosted(status: StatusBarNotification) {
        val connected = connectedAt
        if (connected == 0L || status.user != Process.myUserHandle() || status.postTime < connected) return
        val source = UlakNotificationSource.of(status.packageName) ?: return
        work.launch {
            val start = store.captureStarted(source)
            if (connectedAt != connected || start == 0L || status.postTime < start) return@launch
            val rows = extract(status, source, maxOf(start, connected))
            if (rows.isNotEmpty() && connectedAt == connected) store.append(rows)
        }
    }

    override fun onNotificationRemoved(status: StatusBarNotification) {
        if (status.user == Process.myUserHandle() && UlakNotificationSource.of(status.packageName) != null) {
            UlakStore.notificationAvailabilityChanged()
        }
    }

    private data class Thread(val id: String, val name: String)

    private fun thread(status: StatusBarNotification, style: NotificationCompat.MessagingStyle?): Thread? {
        val notification = status.notification
        val title = style?.conversationTitle.clean(MAX_NAME).ifBlank {
            notification.extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE).clean(MAX_NAME)
        }.ifBlank {
            notification.extras.getCharSequence(Notification.EXTRA_TITLE).clean(MAX_NAME)
        }.ifBlank {
            style?.messages?.lastOrNull()?.person?.name.clean(MAX_NAME)
        }.takeIf { it.isNotBlank() } ?: return null
        val stable = notification.shortcutId.clean(256).ifBlank { title }
        return Thread(digest(status.packageName, stable), title)
    }

    private fun extract(status: StatusBarNotification, source: UlakNotificationSource, cutoff: Long): List<UlakNotificationMessage> {
        val notification = status.notification
        if ((notification.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT)) != 0 ||
            status.key.length !in 1..1_024) return emptyList()
        return try {
            val style = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notification)
            val chat = thread(status, style) ?: return emptyList()
            val rows = style?.messages.orEmpty()
            val now = System.currentTimeMillis()
            fun message(sender: String, text: String, time: Long, unread: Boolean): UlakNotificationMessage? {
                if (text.isBlank() || time < cutoff || time > now) return null
                return UlakNotificationMessage(digest(chat.id, sender, time.toString(), text), chat.id, source,
                    status.packageName, status.key, chat.name, sender, text, time, unread)
            }
            if (rows.isNotEmpty()) {
                return rows.takeLast(25).mapNotNull { row ->
                    val from = row.person
                    val self = from == null || (!from.key.isNullOrBlank() && from.key == style?.user?.key)
                    val sender = if (self) "Ben" else from.name.clean(MAX_NAME).ifBlank { chat.name }
                    message(sender, row.text.clean(MAX_TEXT), row.timestamp, !self)
                }
            }
            if (notification.category != null && notification.category != Notification.CATEGORY_MESSAGE) return emptyList()
            val sender = notification.extras.getCharSequence(Notification.EXTRA_TITLE).clean(MAX_NAME).ifBlank { chat.name }
            val text = notification.extras.getCharSequence(Notification.EXTRA_BIG_TEXT).clean(MAX_TEXT).ifBlank {
                notification.extras.getCharSequence(Notification.EXTRA_TEXT).clean(MAX_TEXT)
            }
            listOfNotNull(message(sender, text, status.postTime, true))
        } catch (_: RuntimeException) {
            emptyList()
        }
    }

    private fun live(message: UlakNotificationMessage): Notification? {
        if (connectedAt == 0L || !store.captureEnabled(message.source)) return null
        return try {
            val status = getActiveNotifications(arrayOf(message.notificationKey)).orEmpty().singleOrNull { entry ->
                entry.user == Process.myUserHandle() && entry.key == message.notificationKey &&
                    entry.packageName == message.packageName && UlakNotificationSource.of(entry.packageName) == message.source
            } ?: return null
            val notification = status.notification
            val style = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(notification)
            notification.takeIf { thread(status, style)?.id == message.conversationId }
        } catch (_: RuntimeException) {
            null
        }
    }

    private data class Reply(val intent: PendingIntent, val input: RemoteInput)

    private fun replyAction(message: UlakNotificationMessage): Reply? {
        val notification = live(message) ?: return null
        for (action in notification.actions.orEmpty()) {
            val target = action.actionIntent?.takeIf { it.creatorPackage == message.packageName } ?: continue
            val input = action.remoteInputs.orEmpty().singleOrNull { it.allowFreeFormInput && it.resultKey.isNotBlank() } ?: continue
            val knownReply = Build.VERSION.SDK_INT >= 28 && action.semanticAction == Notification.Action.SEMANTIC_ACTION_REPLY
            if (knownReply || replyLabels.containsMatchIn(action.title.clean(MAX_NAME))) return Reply(target, input)
        }
        return null
    }

    private fun sendReply(message: UlakNotificationMessage, text: String): Boolean {
        val value = text.trim().takeIf { it.isNotEmpty() && it.length <= MAX_TEXT } ?: return false
        val action = replyAction(message) ?: return false
        val fill = Intent()
        val result = Bundle().apply { putCharSequence(action.input.resultKey, value) }
        RemoteInput.addResultsToIntent(arrayOf(action.input), fill, result)
        if (Build.VERSION.SDK_INT >= 28) RemoteInput.setResultsSource(fill, RemoteInput.SOURCE_FREE_FORM_INPUT)
        return try {
            action.intent.send(this, 0, fill)
            true
        } catch (_: PendingIntent.CanceledException) { false }
          catch (_: SecurityException) { false }
    }

    companion object {
        private const val MAX_NAME = 160
        private const val MAX_TEXT = 2_000
        private val replyLabels = Regex("reply|yanıtla|cevapla|답장", RegexOption.IGNORE_CASE)
        @Volatile private var current: UlakNotifications? = null

        fun hasAccess(context: Context): Boolean {
            if (Build.VERSION.SDK_INT >= 27) {
                val manager = context.getSystemService(NotificationManager::class.java)
                return manager?.isNotificationListenerAccessGranted(ComponentName(context, UlakNotifications::class.java)) == true
            }
            return context.packageName in NotificationManagerCompat.getEnabledListenerPackages(context)
        }

        fun canReply(message: UlakNotificationMessage): Boolean = current?.replyAction(message) != null
        fun reply(message: UlakNotificationMessage, text: String): Boolean = current?.sendReply(message, text) == true

        fun open(context: Context, message: UlakNotificationMessage): Boolean {
            if (UlakNotificationSource.of(message.packageName) != message.source) return false
            val target = current?.live(message)?.contentIntent?.takeIf { it.creatorPackage == message.packageName }
            if (target != null) {
                try {
                    target.send()
                    return true
                } catch (_: PendingIntent.CanceledException) {
                    // The notification can disappear just before opening the app.
                } catch (_: SecurityException) {
                    // Some versions restrict notification intents to System UI.
                }
            }
            val launcher = context.packageManager.getLaunchIntentForPackage(message.packageName) ?: return false
            return try {
                if (context !is Activity) launcher.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(launcher)
                true
            } catch (_: ActivityNotFoundException) { false }
              catch (_: SecurityException) { false }
        }

        private fun CharSequence?.clean(limit: Int): String = this?.take(limit)?.toString()?.trim().orEmpty()

        private fun digest(vararg fields: String): String {
            val input = fields.joinToString("") { "${it.length}:$it" }.toByteArray(Charsets.UTF_8)
            return MessageDigest.getInstance("SHA-256").digest(input).joinToString("") { "%02x".format(it) }
        }
    }
}

internal class UlakRetentionWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result = if (UlakStore(applicationContext).purge()) Result.success() else Result.retry()
}
