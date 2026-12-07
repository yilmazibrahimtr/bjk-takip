package com.bjk.takip

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.KeyguardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.provider.CallLog
import android.provider.Settings
import android.text.InputType
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.DateFormat
import java.util.Date

/** The web shell can open this screen and read a numeric badge. Personal records stay native. */
class UlakActivity : Activity() {
    private enum class Tab(val title: String) { INBOX("Gelen kutusu"), CALLS("Aramalar"), SETTINGS("Ayarlar") }
    private enum class Source(val title: String, val symbol: String) {
        ALL("Tümü", ""), WHATSAPP("WhatsApp", "W"), SMS("SMS", "S"), GMAIL("Gmail", "M"), KAKAO("KakaoTalk", "K")
    }
    private data class Card(val source: Source, val title: String, val detail: String, val time: Long,
        val unread: Boolean, val show: () -> Unit)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var store: UlakStore
    private lateinit var device: UlakDeviceData
    private lateinit var body: LinearLayout
    private lateinit var scroll: ScrollView
    private var dark = true
    private val canvas get() = color(if (dark) "#101113" else "#f1f3f9")
    private val surface get() = color(if (dark) "#1a191c" else "#ffffff")
    private val textColor get() = color(if (dark) "#fff6e9" else "#211720")
    private val subtle get() = color(if (dark) "#ccbdba" else "#55454c")
    private val border get() = color(if (dark) "#745949" else "#dfd5d8")
    private val gold get() = color(if (dark) "#ebc97f" else "#755621")
    private val danger get() = color(if (dark) "#ffabae" else "#a6263d")
    private var unlocked = false
    private var prompting = false
    private var externalResult = false
    private var openSettings = false
    private var biometric: CancellationSignal? = null
    private var tab = Tab.INBOX
    private var filter = Source.ALL
    private var conversation: String? = null
    private var contactQuery = ""
    private var replyDraft = ""
    private var sms = emptyList<UlakSms>()
    private var calls = emptyList<UlakCall>()
    private var contacts = emptyList<UlakContact>()
    private var mail = emptyList<UlakMail>()
    private var deviceJob: Job? = null
    private var mailJob: Job? = null
    private var mailLoading = false
    private var mailError: String? = null
    private var status: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        dark = intent.getBooleanExtra("dark", true)
        window.statusBarColor = canvas
        window.navigationBarColor = canvas
        if (!dark) window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        store = UlakStore(this)
        device = UlakDeviceData(this)
        tab = when (intent.getStringExtra("tab")) { "aramalar" -> Tab.CALLS; "ayarlar" -> Tab.SETTINGS; else -> Tab.INBOX }
        contactQuery = intent.getStringExtra("query").orEmpty().take(100)
        intent.removeExtra("query")
        render()
        scope.launch { UlakStore.changes.collect { if (unlocked && tab == Tab.INBOX) renderInboxBody() } }
        if (store.biometricEnabled()) window.decorView.post { unlock() } else enter()
    }

    override fun onResume() {
        super.onResume()
        if (unlocked && openSettings) {
            openSettings = false
            refreshDevice()
            render()
        }
    }

    override fun onStop() {
        super.onStop()
        if (!prompting && !externalResult && !openSettings && unlocked && store.biometricEnabled()) finish()
    }

    override fun onDestroy() {
        biometric?.cancel()
        scope.cancel()
        super.onDestroy()
    }

    @Deprecated("Handles the in-app conversation before falling back to Android back.")
    override fun onBackPressed() {
        if (unlocked && tab == Tab.INBOX && conversation != null) {
            conversation = null
            replyDraft = ""
            renderInboxBody()
        } else super.onBackPressed()
    }

    private fun color(hex: String) = Color.parseColor(hex)
    private fun dp(value: Int) = (value * resources.displayMetrics.density + .5f).toInt()
    private fun shape(fill: Int, edge: Int = border, radius: Int = 12) = GradientDrawable().apply {
        setColor(fill)
        setStroke(dp(1), edge)
        cornerRadius = dp(radius).toFloat()
    }
    private fun stack() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    private fun label(text: String, size: Int, bold: Boolean = false, ink: Int = textColor) = TextView(this).apply {
        this.text = text
        textSize = size.toFloat()
        setTextColor(ink)
        if (bold) setTypeface(typeface, Typeface.BOLD)
    }
    private fun action(text: String, selected: Boolean = false, run: () -> Unit) = Button(this).apply {
        this.text = text
        isAllCaps = false
        minHeight = dp(46)
        minimumHeight = dp(46)
        setPadding(dp(12), dp(4), dp(12), dp(4))
        setTextColor(if (selected) gold else textColor)
        background = shape(if (selected) color(if (dark) "#3f1d2d" else "#fff6e8") else surface, if (selected) gold else border)
        setOnClickListener { run() }
    }
    private fun LinearLayout.space(view: View, top: Int = 8) = addView(view, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) })
    private fun LinearLayout.note(message: String, ink: Int = subtle) = space(label(message, 13, ink = ink))
    private fun LinearLayout.row(vararg parts: View) {
        val row = LinearLayout(this@UlakActivity).apply { orientation = LinearLayout.HORIZONTAL }
        parts.forEachIndexed { index, part ->
            row.addView(part, LinearLayout.LayoutParams(0, -2, 1f).apply { if (index > 0) marginStart = dp(6) })
        }
        space(row)
    }
    private fun chips(parts: List<View>) = HorizontalScrollView(this).apply {
        isHorizontalScrollBarEnabled = false
        addView(LinearLayout(this@UlakActivity).apply {
            parts.forEach { part -> addView(part, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(6) }) }
        })
    }
    private fun panel(parent: LinearLayout, title: String, detail: String = "", ink: Int = textColor): LinearLayout =
        stack().apply {
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = shape(surface)
            if (title.isNotBlank()) addView(label(title, 16, true, ink))
            if (detail.isNotBlank()) note(detail)
            parent.space(this)
        }

    private fun render() {
        if (isFinishing) return
        val oldScroll = if (::scroll.isInitialized) scroll.scrollY else 0
        val page = stack().apply {
            setBackgroundColor(canvas)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            if (unlocked) row(label("ULAK", 29, true), action("OTAĞ") { finish() })
            else { space(label("ULAK", 31, true)); note("Gelen kutusu ve aramalar") }
        }
        if (unlocked) page.space(chips(Tab.entries.map { current ->
            action(current.title, tab == current) {
                tab = current
                conversation = null
                replyDraft = ""
                status = null
                if (::scroll.isInitialized) scroll.scrollTo(0, 0)
                render()
                if (tab == Tab.CALLS) refreshDevice()
            }
        }))
        body = stack()
        scroll = ScrollView(this).apply {
            isFillViewport = true
            addView(body)
        }
        page.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f).apply { topMargin = dp(8) })
        setContentView(page)
        when {
            !unlocked -> {
                val box = panel(body, "ULAK kilitli", "Mesajları ve aramaları görmek için kimliğini doğrula.")
                status?.let { box.note(it, danger) }
                box.space(action("Kimliği doğrula", true) { unlock() })
                box.space(action("OTAĞ") { finish() })
            }
            tab == Tab.INBOX -> renderInboxBody()
            tab == Tab.CALLS -> renderCalls()
            else -> renderSettings()
        }
        scroll.post { if (::scroll.isInitialized) scroll.scrollTo(0, oldScroll) }
    }

    private fun enter() {
        if (isFinishing || isDestroyed) return
        prompting = false
        unlocked = true
        status = null
        render()
        refreshDevice()
        if (store.gmailEnabled()) requestGmail(false)
    }

    private fun unlock() {
        if (unlocked || prompting || isFinishing) return
        if (!store.biometricEnabled()) return enter()
        val keyguard = getSystemService(KeyguardManager::class.java)
        if (!keyguard.isDeviceSecure) {
            status = "ULAK’ı açmak için telefonda bir ekran kilidi ayarla."
            render()
        } else if (Build.VERSION.SDK_INT < 28) unlockWithDevice(keyguard)
        else {
            prompting = true
            val builder = BiometricPrompt.Builder(this).setTitle("ULAK kilidini aç").setSubtitle("Mesajlar ve aramalar")
            if (Build.VERSION.SDK_INT >= 30) builder.setAllowedAuthenticators(
                BiometricManager.Authenticators.BIOMETRIC_STRONG or BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            else builder.setNegativeButton("Cihaz kilidi", mainExecutor) { _, _ -> unlockWithDevice(keyguard) }
            val signal = CancellationSignal()
            biometric = signal
            try {
                builder.build().authenticate(signal, mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) = enter()
                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                        if (externalResult || isFinishing || isDestroyed) return
                        prompting = false
                        status = "Kimlik doğrulanamadı. Yeniden dene."
                        render()
                    }
                })
            } catch (_: RuntimeException) {
                prompting = false
                unlockWithDevice(keyguard)
            }
        }
    }

    private fun unlockWithDevice(keyguard: KeyguardManager) {
        @Suppress("DEPRECATION")
        val confirm = keyguard.createConfirmDeviceCredentialIntent("ULAK kilidini aç", "Mesajlar ve aramalar")
        if (confirm != null) { prompting = true; launchForResult(confirm, RC_LOCK) }
        else { prompting = false; status = "Cihaz kilidi açılamadı."; render() }
    }

    private fun renderInboxBody() {
        if (!unlocked || !::body.isInitialized) return
        val id = conversation
        if (id != null) return renderConversation(id)
        body.removeAllViews()
        body.space(chips(Source.entries.map { candidate -> action(candidate.title, filter == candidate) {
            filter = candidate; scroll.scrollTo(0, 0); renderInboxBody()
        } }))
        body.space(action("Yenile") {
            refreshDevice()
            if (store.gmailEnabled()) requestGmail(false)
        }, 6)
        status?.let { body.note(it, danger) }
        if (filter in listOf(Source.WHATSAPP, Source.KAKAO)) {
            body.note("Yalnızca bildirim erişimi verildikten sonra gelen mesajlar görünür. Eski mesajlar alınmaz.")
        }
        if (filter == Source.GMAIL || filter == Source.ALL) {
            if (mailLoading) body.note("Gmail yükleniyor…")
            mailError?.let { body.note(it, danger) }
        }
        val cards = mutableListOf<Card>()
        store.messages().groupBy { it.conversationId }.forEach { (id, lines) ->
            val msg = lines.first()
            val source = if (msg.source == UlakNotificationSource.KAKAO) Source.KAKAO else Source.WHATSAPP
            val title = msg.conversation
            val detail = if (msg.sender != title) msg.sender + " · " + msg.text else msg.text
            cards += Card(source, title, detail, msg.time, lines.any { it.unread }) {
                conversation = id
                store.markConversationRead(id)
                scroll.scrollTo(0, 0)
                renderInboxBody()
            }
        }
        sms.forEach { entry -> cards += Card(Source.SMS, entry.sender, entry.text, entry.time, entry.unread) {
            if (!device.openSms(entry)) announce("Mesaj uygulaması açılamadı.")
        } }
        mail.forEach { letter -> cards += Card(Source.GMAIL, listOf(letter.sender, letter.subject).filter(String::isNotBlank).joinToString(" · "), letter.snippet, letter.time, letter.unread) {
            when (UlakGmail.open(this, letter)) {
                UlakGmailOpenResult.MESSAGE -> Unit
                UlakGmailOpenResult.GMAIL -> announce("Gmail açıldı. Bu sürüm iletiyi doğrudan açamıyor.")
                UlakGmailOpenResult.UNAVAILABLE -> announce("Gmail uygulaması açılamadı.")
            }
        } }
        val visible = cards.filter { filter == Source.ALL || filter == it.source }.sortedByDescending { it.time }
        if (visible.isEmpty()) panel(body, "Gelen kutusu boş", "Ayarlar’dan kullanmak istediğin kaynaklara izin verebilirsin.")
        visible.forEach { card ->
            val line = card.detail.lineSequence().firstOrNull().orEmpty()
            val mark = if (card.unread) "● " else ""
            panel(body, "").apply {
                val title = LinearLayout(this@UlakActivity).apply {
                    gravity = android.view.Gravity.CENTER_VERTICAL
                    val symbol = label(card.source.symbol, 14, true, gold).apply {
                        gravity = android.view.Gravity.CENTER
                        background = shape(canvas, border, 15)
                        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                    }
                    addView(symbol, LinearLayout.LayoutParams(dp(30), dp(30)).apply { marginEnd = dp(8) })
                    addView(label(mark + card.title, 16, true, if (card.unread) gold else textColor), LinearLayout.LayoutParams(0, -2, 1f))
                }
                addView(title, 0)
                space(label(line, 14, ink = subtle).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END }, 4)
                note(card.source.title + " · " + date(card.time))
                contentDescription = listOf(card.source.title, card.title, line, date(card.time), if (card.unread) "Okunmamış" else "Okundu").joinToString(", ")
                isFocusable = true
                setOnClickListener { card.show() }
            }
        }
    }

    private fun renderConversation(id: String) {
        val lines = store.messages().filter { it.conversationId == id }
        val newest = lines.firstOrNull()
        if (newest == null) { conversation = null; renderInboxBody(); return }
        body.removeAllViews()
        body.space(action("Gelen kutusu") { conversation = null; replyDraft = ""; renderInboxBody() })
        body.space(label(newest.conversation, 22, true))
        val live = lines.firstOrNull(UlakNotifications::canReply)
        if (live != null) {
            val reply = EditText(this).apply {
                hint = "Yanıt yaz"
                setTextColor(textColor)
                setHintTextColor(subtle)
                isSaveEnabled = false
                setText(replyDraft)
                addTextChangedListener(object : android.text.TextWatcher {
                    override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
                    override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) { replyDraft = s?.toString().orEmpty() }
                    override fun afterTextChanged(s: android.text.Editable?) = Unit
                })
            }
            body.space(reply)
            body.space(action("Yanıtla", true) {
                val text = reply.text.toString().trim()
                if (text.isEmpty()) return@action
                if (UlakNotifications.reply(live, text)) { reply.text.clear(); announce("Yanıt gönderildi.") }
                else { announce("Bildirim kapandı. Sohbeti uygulamada açabilirsin."); renderInboxBody() }
            })
        } else body.note("Hızlı yanıt için etkin bir bildirim gerekir.")
        body.space(action("Uygulamada aç") { if (!UlakNotifications.open(this, newest)) announce("Uygulama açılamadı.") })
        lines.forEach { line ->
            panel(body, line.sender + " · " + date(line.time)).space(label(line.text, 14), 4)
        }
    }

    private fun renderCalls() {
        status?.let { body.note(it, danger) }
        val search = EditText(this).apply {
            hint = "Kişi adı"
            setText(contactQuery)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_WORDS
            setTextColor(textColor)
            setHintTextColor(subtle)
            isSaveEnabled = false
        }
        body.row(search, action("Kişi ara") {
            contactQuery = search.text.toString().trim().take(100)
            if (!allowed(Manifest.permission.READ_CONTACTS)) return@action request(Manifest.permission.READ_CONTACTS, RC_CONTACTS)
            refreshDevice()
        })
        if (contactQuery.isNotBlank()) {
            body.space(label("Kişi sonuçları", 18, true))
            if (contacts.isEmpty()) body.note("Kişi sonucu yok.")
            contacts.forEach { contact -> contactCard(contact, favorite = false) }
        }
        body.space(label("Favoriler", 20, true), 14)
        body.space(action("Favori kişi seç") {
            if (allowed(Manifest.permission.READ_CONTACTS)) launchForResult(device.contactPicker(), RC_PICK)
            else request(Manifest.permission.READ_CONTACTS, RC_CONTACTS)
        })
        store.favorites().forEach { contactCard(it, favorite = true) }
        body.space(label("Son aramalar", 20, true), 16)
        if (!allowed(Manifest.permission.READ_CALL_LOG)) body.space(action("Arama geçmişine izin ver") { request(Manifest.permission.READ_CALL_LOG, RC_CALL_LOG) })
        calls.forEach { call ->
            val missed = call.type == CallLog.Calls.MISSED_TYPE
            val type = when (call.type) {
                CallLog.Calls.INCOMING_TYPE -> "Gelen"
                CallLog.Calls.OUTGOING_TYPE -> "Giden"
                CallLog.Calls.MISSED_TYPE -> "Cevapsız"
                else -> "Diğer"
            }
            val duration = (call.durationSeconds / 60).toString() + " dk " + (call.durationSeconds % 60) + " sn"
            panel(body, call.name.ifBlank { call.number.ifBlank { "Bilinmeyen numara" } },
                "$type · $duration · " + date(call.time), if (missed) danger else textColor)
        }
    }

    private fun contactCard(contact: UlakContact, favorite: Boolean) {
        val box = panel(body, contact.name, contact.number)
        box.row(action("Ara") {
            if (!device.dial(contact)) announce("Telefon uygulaması açılamadı.")
        }, action("WhatsApp") {
            scope.launch {
                when (device.openWhatsApp(contact, store.region() ?: device.defaultRegion())) {
                    UlakWhatsAppResult.CALL -> Unit
                    UlakWhatsAppResult.CHAT -> announce("WhatsApp sohbeti açıldı.")
                    UlakWhatsAppResult.UNAVAILABLE -> announce("WhatsApp açılamadı. Numarayı ülke koduyla kontrol et.")
                }
            }
        })
        box.space(action(if (favorite) "Favoriden çıkar" else "Favoriye ekle") {
            store.setFavorite(contact, !favorite); render()
        })
    }

    private fun renderSettings() {
        status?.let { body.note(it, danger) }
        val access = UlakNotifications.hasAccess(this)
        for (source in UlakNotificationSource.entries) {
            val name = if (source == UlakNotificationSource.WHATSAPP) "WhatsApp" else "KakaoTalk"
            val enabled = store.captureEnabled(source)
            val box = panel(body, name, if (enabled && access) "Bildirimler açık" else "Bildirimler kapalı")
            if (enabled && access) box.space(action("Kapat") { store.setCaptureEnabled(source, false); render() })
            else box.space(action("İzin ver") {
                store.setCaptureEnabled(source, true)
                if (access) render() else showSystem(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            })
        }
        permissionCard("SMS", Manifest.permission.READ_SMS, RC_SMS)
        permissionCard("Kişiler", Manifest.permission.READ_CONTACTS, RC_CONTACTS)
        permissionCard("Son aramalar", Manifest.permission.READ_CALL_LOG, RC_CALL_LOG)
        permissionCard("Doğrudan arama", Manifest.permission.CALL_PHONE, RC_PHONE)
        val gmail = panel(body, "Gmail", mailError ?: if (store.gmailEnabled()) "Gmail bağlı" else "Gmail bağlı değil")
        gmail.space(action(if (store.gmailEnabled()) "Gmail’i yenile" else "İzin ver") { requestGmail(true) })
        if (store.gmailEnabled()) gmail.space(action("Gmail bağlantısını kapat") {
            mailJob?.cancel(); mail = emptyList(); mailLoading = false; mailError = null
            store.setGmailEnabled(false); store.setDeviceUnread("gmail", 0); render()
        })
        val secure = store.biometricEnabled()
        val privacy = panel(body, "Biyometrik kilit", if (secure) "Açık" else "Kapalı")
        privacy.space(action(if (secure) "Kapat" else "Aç") { store.setBiometricEnabled(!secure); render() })
        val region = panel(body, "Telefon ülke kodu", "Ülke kodu bulunmayan kişiler için kullanılır.")
        val country = store.region() ?: device.defaultRegion()
        region.row(action("Türkiye +90", country == "TR") { store.setRegion("TR"); render() },
            action("Kore +82", country == "KR") { store.setRegion("KR"); render() })
        val data = panel(body, "Bildirim geçmişi", "WhatsApp ve KakaoTalk bildirimleri en fazla 30 gün tutulur.")
        data.space(action("Tümünü sil") {
            AlertDialog.Builder(this).setTitle("Bildirim geçmişi silinsin mi?")
                .setMessage("ULAK’ta saklanan WhatsApp ve KakaoTalk bildirimleri silinecek.")
                .setNegativeButton("Vazgeç", null).setPositiveButton("Sil") { _, _ -> store.clearMessages(); render() }.show()
        })
        if (Build.VERSION.SDK_INT >= 33) {
            val restricted = panel(body, "Kısıtlı ayarlar", "Uygulama bilgisi → sağ üstteki ⋮ → Kısıtlı ayarlara izin ver")
            restricted.space(action("Uygulama bilgisi") { openApplicationInfo() })
        }
    }

    private fun permissionCard(name: String, permission: String, code: Int) {
        val granted = allowed(permission)
        val box = panel(body, name, if (granted) "İzin verildi" else "İzin verilmedi")
        if (!granted) box.space(action("İzin ver") { request(permission, code) })
    }
    private fun allowed(permission: String) = checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
    private fun request(permission: String, code: Int) {
        if (!unlocked || allowed(permission)) return
        externalResult = true
        try { requestPermissions(arrayOf(permission), code) }
        catch (_: RuntimeException) { externalResult = false; announce("İzin penceresi açılamadı.") }
    }
    private fun showSystem(action: String, data: Uri? = null) {
        try { openSettings = true; startActivity(Intent(action, data)) }
        catch (_: RuntimeException) { openSettings = false; announce("Ayarlar ekranı açılamadı.") }
    }
    private fun openApplicationInfo() = showSystem(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + packageName))
    private fun launchForResult(intent: Intent, code: Int) {
        try { externalResult = true; startActivityForResult(intent, code) }
        catch (_: RuntimeException) { externalResult = false; prompting = false; announce("İşlem açılamadı."); render() }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        externalResult = false
        if (!unlocked) return
        val granted = grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED
        if (!granted && Build.VERSION.SDK_INT >= 33 && requestCode in listOf(RC_SMS, RC_CALL_LOG)) {
            AlertDialog.Builder(this).setTitle("İzin verilmedi")
                .setMessage("Uygulama bilgisi → sağ üstteki ⋮ → Kısıtlı ayarlara izin ver. Ardından ULAK’ta izin düğmesine tekrar dokun.")
                .setNegativeButton("Kapat", null).setPositiveButton("Uygulama bilgisi") { _, _ -> openApplicationInfo() }.show()
        }
        refreshDevice()
        render()
    }

    @Deprecated("Handles native consent separately from the web shell.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        externalResult = false
        when (requestCode) {
            RC_LOCK -> if (resultCode == RESULT_OK) enter() else { prompting = false; status = "Kimlik doğrulaması iptal edildi."; render() }
            RC_PICK -> if (unlocked && resultCode == RESULT_OK) data?.data?.let { uri ->
                scope.launch {
                    val person = withContext(Dispatchers.IO) { loadOrNull { device.pickedContact(uri) } }
                    if (person == null) announce("Bu kişinin telefon numarası okunamadı.")
                    else if (unlocked) { store.setFavorite(person, true); render() }
                }
            }
            RC_GMAIL -> if (unlocked) {
                if (resultCode == RESULT_OK && data != null) {
                    val auth = try {
                        Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data)
                    } catch (_: com.google.android.gms.common.api.ApiException) { null }
                    if (auth != null) gmailAuthorized(auth, true) else gmailFailed("Gmail onayı okunamadı.")
                } else gmailFailed("Gmail izni verilmedi. Ayarlar’dan yeniden deneyebilirsin.")
            }
        }
    }

    private inline fun <T> loadOrNull(block: () -> T): T? = try { block() } catch (_: RuntimeException) { null }
    private fun refreshDevice() {
        if (!unlocked) return
        deviceJob?.cancel()
        val query = contactQuery
        deviceJob = scope.launch {
            val data = withContext(Dispatchers.IO) {
                Triple(loadOrNull(device::sms).orEmpty(), loadOrNull(device::recentCalls).orEmpty(),
                    if (query.isBlank()) emptyList() else loadOrNull { device.searchContacts(query) }.orEmpty())
            }
            sms = data.first
            calls = data.second
            contacts = data.third
            store.setDeviceUnread("sms", sms.count { it.unread })
            if (unlocked) render()
        }
    }

    private fun requestGmail(interactive: Boolean) {
        if (!unlocked || mailLoading) return
        mailLoading = true
        mailError = null
        render()
        Identity.getAuthorizationClient(this).authorize(UlakGmail.authorizationRequest())
            .addOnSuccessListener(this) { result ->
                if (!unlocked || isFinishing) return@addOnSuccessListener
                if (result.hasResolution()) {
                    val pending = result.pendingIntent
                    if (!interactive || pending == null) gmailFailed("Gmail onayı gerekiyor. ULAK Ayarları’ndan izin ver.")
                    else try {
                        externalResult = true
                        startIntentSenderForResult(pending.intentSender, RC_GMAIL, null, 0, 0, 0)
                    } catch (_: Exception) { externalResult = false; gmailFailed("Gmail izin ekranı açılamadı.") }
                } else gmailAuthorized(result, interactive)
            }
            .addOnFailureListener(this) { gmailFailed("Gmail onayı alınamadı. Hesabı ve Google Cloud’daki Gmail API ayarını kontrol et.") }
    }

    private fun gmailAuthorized(result: AuthorizationResult, interactive: Boolean) {
        mailJob?.cancel()
        mailJob = scope.launch {
            try {
                val token = UlakGmail.token(result)
                if (interactive) store.setGmailEnabled(true)
                mail = UlakGmail.inbox(token)
                store.setDeviceUnread("gmail", mail.count { it.unread })
                mailLoading = false
                if (unlocked) render()
            } catch (error: UlakGmailException) {
                if (error.invalidToken) { mail = emptyList(); store.setDeviceUnread("gmail", 0) }
                gmailFailed(error.failure.message)
            } catch (cancel: CancellationException) { throw cancel }
            catch (_: Exception) { gmailFailed("Gmail gelen kutusu yüklenemedi.") }
        }
    }

    private fun gmailFailed(message: String) {
        mailLoading = false
        mailError = message
        if (unlocked && !isFinishing) render()
    }

    private fun date(time: Long) = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(time))
    private fun announce(text: String) = Toast.makeText(this, text, Toast.LENGTH_SHORT).show()

    companion object {
        private const val RC_LOCK = 830
        private const val RC_PICK = 831
        private const val RC_GMAIL = 832
        private const val RC_SMS = 833
        private const val RC_CONTACTS = 834
        private const val RC_CALL_LOG = 835
        private const val RC_PHONE = 836
    }
}
