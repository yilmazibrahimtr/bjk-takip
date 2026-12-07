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
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ImageView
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
import java.io.IOException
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
    private var biometric: CancellationSignal? = null
    private var tab = Tab.INBOX
    private var filter = Source.ALL
    private var unreadOnly = false
    private var pendingPhoto: UlakContact? = null
    private var sharedText: String? = null
    private var conversation: String? = null
    private var contactQuery = ""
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
        sharedText = intent.getStringExtra(EXTRA_SHARED_TEXT)
        intent.removeExtra(EXTRA_SHARED_TEXT)
        store = UlakStore(this)
        device = UlakDeviceData(this)
        tab = when (intent.getStringExtra("tab")) { "aramalar" -> Tab.CALLS; "ayarlar" -> Tab.SETTINGS; else -> Tab.INBOX }
        contactQuery = intent.getStringExtra("query").orEmpty().take(100)
        intent.removeExtra("query")
        render()
        scope.launch { UlakStore.changes.collect { if (unlocked && tab == Tab.INBOX) renderInboxBody() } }
        if (store.biometricEnabled()) window.decorView.post { unlock() } else enter()
    }

    override fun onStop() {
        super.onStop()
        if (!prompting && !externalResult && unlocked && store.biometricEnabled()) finish()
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
        sharedText?.let { text -> sharedText = null; showMessageForm(text) }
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
        val history = store.messages()
        body.row(action("Mesaj ekle") { showMessageForm() }, action("Okunmamış", unreadOnly) {
            unreadOnly = !unreadOnly
            renderInboxBody()
        })
        body.note("SMS, WhatsApp veya KakaoTalk mesajını paylaş ya da buraya yapıştır.")
        if (history.isEmpty()) filter = Source.ALL
        else {
            val sources = history.map { sourceOf(it.source) }.toSet()
            val filters = listOf(Source.ALL, Source.GMAIL) + Source.entries.filter { it in sources }
            if (filter !in filters) filter = Source.ALL
            body.space(chips(filters.map { candidate -> action(candidate.title, filter == candidate) {
                filter = candidate
                scroll.scrollTo(0, 0)
                renderInboxBody()
            } }))
        }
        status?.let { body.note(it, danger) }
        if (filter == Source.GMAIL || filter == Source.ALL) {
            if (store.gmailEnabled()) body.space(action("Gmail’i yenile") { requestGmail(false) }, 6)
            if (mailLoading) body.note("Gmail yükleniyor…")
            mailError?.let { body.note(it, danger) }
        }
        val cards = mutableListOf<Card>()
        history.groupBy { it.conversationId }.forEach { (id, lines) ->
            val msg = lines.first()
            val source = sourceOf(msg.source)
            val title = msg.conversation
            val detail = if (msg.sender != title) msg.sender + " · " + msg.text else msg.text
            cards += Card(source, title, detail, msg.time, lines.any { it.unread }) {
                conversation = id
                store.markConversationRead(id)
                scroll.scrollTo(0, 0)
                renderInboxBody()
            }
        }
        mail.forEach { letter -> cards += Card(Source.GMAIL, listOf(letter.sender, letter.subject).filter(String::isNotBlank).joinToString(" · "), letter.snippet, letter.time, letter.unread) {
            when (UlakGmail.open(this, letter)) {
                UlakGmailOpenResult.MESSAGE -> Unit
                UlakGmailOpenResult.GMAIL -> announce("Gmail açıldı. Bu sürüm iletiyi doğrudan açamıyor.")
                UlakGmailOpenResult.UNAVAILABLE -> announce("Gmail uygulaması açılamadı.")
            }
        } }
        val visible = cards.filter { (filter == Source.ALL || filter == it.source) && (!unreadOnly || it.unread) }.sortedByDescending { it.time }
        if (visible.isEmpty()) panel(body, if (unreadOnly) "Okunmamış mesaj yok" else "Gelen kutusu boş",
            if (unreadOnly) "" else "Bir mesaj ekleyebilir veya Gmail’i ULAK ayarlarından bağlayabilirsin.")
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

    private fun sourceOf(source: UlakNotificationSource) = when (source) {
        UlakNotificationSource.WHATSAPP -> Source.WHATSAPP
        UlakNotificationSource.SMS -> Source.SMS
        UlakNotificationSource.KAKAO -> Source.KAKAO
    }

    private fun renderConversation(id: String) {
        val lines = store.messages().filter { it.conversationId == id }
        val newest = lines.firstOrNull()
        if (newest == null) { conversation = null; renderInboxBody(); return }
        body.removeAllViews()
        body.space(action("Gelen kutusu") { conversation = null; renderInboxBody() })
        body.space(label(newest.conversation, 22, true))
        body.note("Bu sohbetteki yerel kayıtlar 30 gün saklanır.")
        lines.forEach { line ->
            panel(body, line.sender + " · " + date(line.time)).space(label(line.text, 14), 4)
        }
    }

    private fun showMessageForm(text: String = "") {
        if (!unlocked) return
        val fields = stack().apply { setPadding(dp(20), 0, dp(20), 0) }
        val sources = UlakNotificationSource.entries
        val channel = android.widget.Spinner(this).apply {
            adapter = android.widget.ArrayAdapter(this@UlakActivity, android.R.layout.simple_spinner_dropdown_item, sources.map { it.label })
            contentDescription = "Mesajın kaynağı"
        }
        val sender = EditText(this).apply { hint = "Gönderen (isteğe bağlı)"; isSaveEnabled = false }
        val bodyText = EditText(this).apply {
            hint = "Mesaj metni"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            filters = arrayOf(android.text.InputFilter.LengthFilter(2_000))
            isSaveEnabled = false
            setText(text)
        }
        fields.space(channel)
        fields.space(sender)
        fields.space(bodyText)
        val dialog = AlertDialog.Builder(this).setTitle("Mesaj ekle").setView(fields)
            .setNegativeButton("Vazgeç", null).setPositiveButton("Okunmamış olarak kaydet", null).create()
        dialog.show()
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if (bodyText.text.isBlank()) { bodyText.error = "Mesaj metnini gir."; return@setOnClickListener }
            val source = sources[channel.selectedItemPosition]
            val who = sender.text.toString()
            val message = bodyText.text.toString()
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = false
            scope.launch {
                val saved = withContext(Dispatchers.IO) { store.addSharedMessage(source, who, message) }
                if (saved) {
                    filter = Source.ALL
                    unreadOnly = true
                    dialog.dismiss()
                    renderInboxBody()
                } else {
                    bodyText.error = "Mesaj kaydedilemedi."
                    dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = true
                }
            }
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
        store.favorites().chunked(2).forEach { contacts ->
            val cells = List(2) { stack() }
            body.row(*cells.toTypedArray())
            contacts.forEachIndexed { index, contact -> contactCard(contact, favorite = true, parent = cells[index]) }
        }
    }

    private fun contactCard(contact: UlakContact, favorite: Boolean, parent: LinearLayout = body) {
        val box = panel(parent, if (favorite) "" else contact.name, if (favorite) "" else contact.number)
        if (favorite) box.setPadding(dp(4), dp(10), dp(4), dp(10))
        val actionGap = 4
        val actionWidth = ((resources.configuration.screenWidthDp - 66) / 6).coerceIn(32, 48)
        val favoriteWidth = 3 * actionWidth + 2 * actionGap
        if (favorite) {
            val initials = contact.name.split(Regex("\\s+")).filter { it.isNotEmpty() }.take(2).joinToString("") { it.take(1) }
            val avatar = android.widget.FrameLayout(this).apply {
                background = shape(canvas, border, favoriteWidth / 2)
                outlineProvider = ViewOutlineProvider.BACKGROUND
                clipToOutline = true
                isFocusable = true
                contentDescription = "${contact.name} için fotoğraf seç"
                setOnClickListener {
                    pendingPhoto = contact
                    launchForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), RC_PHOTO)
                }
            }
            val image = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP; visibility = View.INVISIBLE }
            avatar.addView(label(initials.uppercase(), 20, true, gold).apply { gravity = Gravity.CENTER }, android.widget.FrameLayout.LayoutParams(-1, -1))
            avatar.addView(image, android.widget.FrameLayout.LayoutParams(-1, -1))
            box.addView(avatar, LinearLayout.LayoutParams(dp(favoriteWidth), dp(favoriteWidth)).apply { gravity = Gravity.CENTER_HORIZONTAL })
            box.space(label(contact.name, 16, true).apply { gravity = Gravity.CENTER })
            scope.launch {
                val photo = withContext(Dispatchers.IO) { store.photo(contact) }
                if (photo != null && image.isAttachedToWindow) {
                    image.setImageBitmap(photo)
                    image.visibility = View.VISIBLE
                } else photo?.recycle()
            }
        }
        val dial: () -> Unit = {
            if (!device.dial(contact)) announce("Telefon uygulaması açılamadı.")
        }
        val whatsapp: () -> Unit = {
            scope.launch {
                when (device.openWhatsApp(contact, store.region() ?: device.defaultRegion())) {
                    UlakWhatsAppResult.CALL -> Unit
                    UlakWhatsAppResult.CHAT -> announce("WhatsApp sohbeti açıldı.")
                    UlakWhatsAppResult.UNAVAILABLE -> announce("WhatsApp açılamadı. Numarayı ülke koduyla kontrol et.")
                }
            }
        }
        val favoriteAction = { store.setFavorite(contact, !favorite); render() }
        if (favorite) {
            val controls = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                listOf(
                    compactAction("Ara", R.drawable.ulak_phone, dial),
                    compactAction("WhatsApp", R.drawable.ulak_whatsapp, whatsapp),
                    compactAction("Favoriden çıkar", android.R.drawable.ic_menu_close_clear_cancel, favoriteAction),
                ).forEachIndexed { index, button ->
                    addView(button, LinearLayout.LayoutParams(dp(actionWidth), dp(48)).apply { if (index > 0) marginStart = dp(actionGap) })
                }
            }
            box.addView(controls, LinearLayout.LayoutParams(dp(favoriteWidth), dp(48)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                topMargin = dp(6)
            })
        } else {
            box.row(iconAction("Ara", R.drawable.ulak_phone, dial), iconAction("WhatsApp", R.drawable.ulak_whatsapp, whatsapp))
            box.space(action("Favoriye ekle", run = favoriteAction))
        }
    }

    private fun compactAction(title: String, icon: Int, run: () -> Unit) = android.widget.ImageButton(this).apply {
        contentDescription = title
        setImageResource(icon)
        imageTintList = android.content.res.ColorStateList.valueOf(textColor)
        background = shape(surface, border, 10)
        scaleType = ImageView.ScaleType.CENTER
        setOnClickListener { run() }
    }

    private fun iconAction(label: String, icon: Int, onClick: () -> Unit) = action(label, run = onClick).apply {
        val glyph = getDrawable(icon)?.mutate()
        glyph?.setTint(textColor)
        compoundDrawablePadding = dp(6)
        setCompoundDrawablesRelativeWithIntrinsicBounds(glyph, null, null, null)
    }

    private fun renderSettings() {
        status?.let { body.note(it, danger) }
        permissionCard("Kişiler", Manifest.permission.READ_CONTACTS, RC_CONTACTS)
        permissionCard("Doğrudan arama", Manifest.permission.CALL_PHONE, RC_PHONE)
        val gmail = panel(body, "Gmail", mailError ?: if (store.gmailEnabled()) "Gmail bağlı" else "Gmail bağlı değil")
        gmail.space(action(if (store.gmailEnabled()) "Gmail’i yenile" else "İzin ver") { requestGmail(true) })
        if (store.gmailEnabled()) gmail.space(action("Gmail bağlantısını kapat") {
            mailJob?.cancel(); mail = emptyList(); mailLoading = false; mailError = null
            store.setGmailEnabled(false); store.setGmailUnread(0); render()
        })
        val secure = store.biometricEnabled()
        val privacy = panel(body, "Biyometrik kilit", if (secure) "Açık" else "Kapalı")
        privacy.space(action(if (secure) "Kapat" else "Aç") { store.setBiometricEnabled(!secure); render() })
        val region = panel(body, "Telefon ülke kodu", "Ülke kodu bulunmayan kişiler için kullanılır.")
        val country = store.region() ?: device.defaultRegion()
        region.row(action("Türkiye +90", country == "TR") { store.setRegion("TR"); render() },
            action("Kore +82", country == "KR") { store.setRegion("KR"); render() })
        if (store.messages().isEmpty()) return
        val data = panel(body, "Cihazdaki mesajlar", "Yerel mesajlar en fazla 30 gün tutulur.")
        data.space(action("Tümünü sil") {
            AlertDialog.Builder(this).setTitle("Yerel mesajlar silinsin mi?")
                .setMessage("ULAK’ta saklanan WhatsApp, SMS ve KakaoTalk mesajları silinecek.")
                .setNegativeButton("Vazgeç", null).setPositiveButton("Sil") { _, _ -> store.clearMessages(); render() }.show()
        })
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
    private fun launchForResult(intent: Intent, code: Int) {
        try { externalResult = true; startActivityForResult(intent, code) }
        catch (_: RuntimeException) { externalResult = false; prompting = false; announce("İşlem açılamadı."); render() }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        externalResult = false
        if (!unlocked) return
        refreshDevice()
        render()
    }

    @Deprecated("Handles native consent separately from the web shell.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        externalResult = false
        when (requestCode) {
            RC_LOCK -> if (resultCode == RESULT_OK) enter() else { prompting = false; status = "Kimlik doğrulaması iptal edildi."; render() }
            RC_PHOTO -> {
                val contact = pendingPhoto
                val uri = data?.data
                pendingPhoto = null
                if (unlocked && resultCode == RESULT_OK && contact != null && uri != null) scope.launch {
                    val saved = withContext(Dispatchers.IO) {
                        try { store.setPhoto(contact, uri) }
                        catch (_: IOException) { false }
                        catch (_: SecurityException) { false }
                    }
                    if (saved) render() else announce("Fotoğraf kaydedilemedi.")
                }
            }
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
        if (query.isBlank()) {
            contacts = emptyList()
            if (tab == Tab.CALLS) render()
            return
        }
        deviceJob = scope.launch {
            contacts = withContext(Dispatchers.IO) {
                loadOrNull { device.searchContacts(query) }.orEmpty()
            }
            if (unlocked && tab == Tab.CALLS) render()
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
                store.setGmailUnread(mail.count { it.unread })
                mailLoading = false
                if (unlocked) render()
            } catch (error: UlakGmailException) {
                if (error.invalidToken) { mail = emptyList(); store.setGmailUnread(0) }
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
        internal const val EXTRA_SHARED_TEXT = "tamga.ulak.shared_text"
        private const val RC_PHOTO = 837
        private const val RC_LOCK = 830
        private const val RC_PICK = 831
        private const val RC_GMAIL = 832
        private const val RC_CONTACTS = 834
        private const val RC_PHONE = 836
    }
}
