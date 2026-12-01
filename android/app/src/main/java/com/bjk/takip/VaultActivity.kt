package com.bjk.takip

import android.app.Activity
import android.app.AlertDialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.ArrayAdapter
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Şifre kasası. Tamamen yerel (WebView'den bağımsız), ana şifreden türetilen AES-256-GCM anahtarıyla şifreli.
 * Kayıtlar yalnızca telefonda, uygulamanın kendi klasöründe (vault.json) tutulur.
 */
class VaultActivity : Activity() {
    companion object {
        private const val ITER = 210_000
        private const val KS_ALIAS = "bjk_vault_bio"
        private const val RC_EXPORT = 901
        private const val RC_IMPORT = 902
        val TYPES = listOf("Sosyal medya", "Uygulama / site", "E-posta", "Banka / kart", "Wi-Fi", "Diğer")
    }

    private val BG = Color.parseColor("#0B0B0B"); private val CARD = Color.parseColor("#1A1A1A")
    private val FG = Color.WHITE; private val MUTE = Color.parseColor("#9A9A9A"); private val RED = Color.parseColor("#D7141E")
    private var key: SecretKey? = null
    private var items = JSONArray()
    private var query = ""
    private var external = false
    private val ui = Handler(Looper.getMainLooper())

    private fun file() = File(filesDir, "vault.json")
    private fun prefs() = getSharedPreferences("vault", Context.MODE_PRIVATE)
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        if (file().exists()) showLock() else showSetup()
    }

    override fun onPause() {
        super.onPause()
        if (!external && !isChangingConfigurations) { key = null; items = JSONArray(); finish() }
    }

    override fun onResume() { super.onResume(); external = false }

    // ---------------- kripto ----------------
    private fun rnd(n: Int) = ByteArray(n).also { SecureRandom().nextBytes(it) }
    private fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)
    private fun unb64(s: String) = Base64.decode(s, Base64.NO_WRAP)

    private fun derive(pw: CharArray, salt: ByteArray, iter: Int): SecretKey {
        val f = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        val raw = f.generateSecret(PBEKeySpec(pw, salt, iter, 256)).encoded
        return SecretKeySpec(raw, "AES")
    }

    private fun seal(k: SecretKey, plain: ByteArray): Pair<ByteArray, ByteArray> {
        val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, k)
        return c.iv to c.doFinal(plain)
    }

    private fun open(k: SecretKey, iv: ByteArray, ct: ByteArray): ByteArray {
        val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, k, GCMParameterSpec(128, iv))
        return c.doFinal(ct)
    }

    private fun meta(): JSONObject = JSONObject(file().readText())

    private fun save() {
        val k = key ?: return
        val m = if (file().exists()) meta() else JSONObject()
        val (iv, ct) = seal(k, JSONObject().put("items", items).toString().toByteArray())
        m.put("v", 1).put("iv", b64(iv)).put("ct", b64(ct))
        val tmp = File(filesDir, "vault.tmp"); tmp.writeText(m.toString()); tmp.renameTo(file())
    }

    private fun unlockWith(k: SecretKey): Boolean = try {
        val m = meta()
        items = JSONObject(String(open(k, unb64(m.getString("iv")), unb64(m.getString("ct"))))).getJSONArray("items")
        key = k; true
    } catch (e: Exception) { false }

    // ---------------- biyometri ----------------
    private fun bioAvailable() = Build.VERSION.SDK_INT >= 28
    private fun bioEnabled() = bioAvailable() && prefs().contains("wrap")

    private fun bioKey(create: Boolean): SecretKey? {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(KS_ALIAS, null) as? SecretKey)?.let { return it }
        if (!create) return null
        val g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val b = KeyGenParameterSpec.Builder(KS_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setUserAuthenticationRequired(true)
        if (Build.VERSION.SDK_INT >= 24) b.setInvalidatedByBiometricEnrollment(true)
        g.init(b.build()); return g.generateKey()
    }

    private fun disableBio() {
        prefs().edit().remove("wrap").remove("wiv").apply()
        try { KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(KS_ALIAS) } catch (_: Exception) { }
    }

    private fun bioPrompt(cipher: Cipher, title: String, ok: (Cipher) -> Unit) {
        if (Build.VERSION.SDK_INT < 28) return
        external = true
        val p = BiometricPrompt.Builder(this).setTitle(title).setSubtitle("Kafkas Kartalı kasası")
            .setNegativeButton("Ana şifre", mainExecutor) { _, _ -> }.build()
        p.authenticate(BiometricPrompt.CryptoObject(cipher), CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { external = false; result.cryptoObject?.cipher?.let(ok) }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                external = false
                if (errorCode != BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED && errorCode != BiometricPrompt.BIOMETRIC_ERROR_CANCELED) toast(errString.toString())
            }
        })
    }

    private fun enableBio() {
        val k = key ?: return
        try {
            disableBio()
            val c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, bioKey(true))
            bioPrompt(c, "Parmak izini etkinleştir") { cc ->
                val w = cc.doFinal(k.encoded)
                prefs().edit().putString("wrap", b64(w)).putString("wiv", b64(cc.iv)).apply()
                toast("Parmak iziyle açma etkin"); showList()
            }
        } catch (e: Exception) { toast("Parmak izi kurulamadı: ${e.message}") }
    }

    private fun bioUnlock() {
        try {
            val c = Cipher.getInstance("AES/GCM/NoPadding")
            c.init(Cipher.DECRYPT_MODE, bioKey(false) ?: run { disableBio(); return }, GCMParameterSpec(128, unb64(prefs().getString("wiv", "")!!)))
            bioPrompt(c, "Kasayı aç") { cc ->
                val raw = cc.doFinal(unb64(prefs().getString("wrap", "")!!))
                if (unlockWith(SecretKeySpec(raw, "AES"))) showList() else toast("Açılamadı, ana şifreyi kullanın")
            }
        } catch (e: android.security.keystore.KeyPermanentlyInvalidatedException) {
            disableBio(); toast("Parmak izleri değişmiş; ana şifreyle açıp yeniden etkinleştirin")
        } catch (e: Exception) { toast("Parmak izi kullanılamadı") }
    }

    // ---------------- görünüm yardımcıları ----------------
    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_SHORT).show()
    private fun tv(s: String, size: Float = 15f, color: Int = FG, bold: Boolean = false) = TextView(this).apply {
        text = s; textSize = size; setTextColor(color); if (bold) typeface = Typeface.DEFAULT_BOLD
    }
    private fun btn(s: String, primary: Boolean = true, onClick: () -> Unit) = Button(this).apply {
        text = s; isAllCaps = false; setTextColor(if (primary) Color.BLACK else FG); textSize = 15f
        background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(if (primary) FG else CARD); if (!primary) setStroke(dp(1), Color.parseColor("#333333")) }
        setOnClickListener { onClick() }
    }
    private fun input(hint: String, secret: Boolean = false, value: String = "", type: Int = InputType.TYPE_CLASS_TEXT) = EditText(this).apply {
        this.hint = hint; setText(value); setTextColor(FG); setHintTextColor(MUTE); textSize = 16f
        inputType = if (secret) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else type
        background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(CARD) }
        setPadding(dp(14), dp(12), dp(14), dp(12))
    }
    private fun col(): LinearLayout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(22), dp(18), dp(22)) }
    private fun LinearLayout.add(v: View, top: Int = 10): View { addView(v, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) }); return v }
    private fun screen(content: LinearLayout) { val s = ScrollView(this); s.setBackgroundColor(BG); s.addView(content); setContentView(s) }

    // ---------------- ekranlar ----------------
    private fun showSetup() {
        val c = col()
        c.add(tv("🔒 Şifre kasası", 24f, bold = true), 0)
        c.add(tv("Kasayı korumak için bir ana şifre belirleyin. Bu şifre hiçbir yere gönderilmez ve unutulursa kurtarılamaz; kayıtlarınızı açmanın tek yolu odur.", 14f, MUTE))
        val p1 = input("Ana şifre (en az 8 karakter)", true); c.add(p1, 18)
        val p2 = input("Ana şifre (tekrar)", true); c.add(p2)
        c.add(btn("Kasayı oluştur") {
            val a = p1.text.toString(); val b = p2.text.toString()
            when {
                a.length < 8 -> toast("En az 8 karakter olmalı")
                a != b -> toast("Şifreler aynı değil")
                else -> busy("Hazırlanıyor…") {
                    val salt = rnd(16); val k = derive(a.toCharArray(), salt, ITER)
                    file().writeText(JSONObject().put("salt", b64(salt)).put("iter", ITER).toString())
                    key = k; items = JSONArray(); save()
                    ui.post { if (bioAvailable()) askBio() else showList() }
                }
            }
        }, 18)
        screen(c)
    }

    private fun askBio() {
        AlertDialog.Builder(this).setTitle("Parmak iziyle açılsın mı?")
            .setMessage("Kasayı ana şifreyi yazmadan parmak izinizle açabilirsiniz. Ana şifre her zaman geçerli kalır.")
            .setPositiveButton("Evet") { _, _ -> enableBio() }.setNegativeButton("Şimdi değil") { _, _ -> showList() }.show()
    }

    private fun showLock() {
        val c = col()
        c.add(tv("🔒 Şifre kasası", 24f, bold = true), 0)
        c.add(tv("Kasa kilitli.", 14f, MUTE))
        val p = input("Ana şifre", true); c.add(p, 18)
        c.add(btn("Aç") {
            val pw = p.text.toString(); if (pw.isEmpty()) return@btn
            busy("Açılıyor…") {
                val m = meta(); val k = derive(pw.toCharArray(), unb64(m.getString("salt")), m.optInt("iter", ITER))
                val ok = unlockWith(k)
                ui.post { if (ok) showList() else toast("Ana şifre yanlış") }
            }
        }, 14)
        if (bioEnabled()) { c.add(btn("Parmak iziyle aç", false) { bioUnlock() }); ui.postDelayed({ bioUnlock() }, 300) }
        screen(c)
    }

    private fun busy(msg: String, work: () -> Unit) {
        val d = AlertDialog.Builder(this).setMessage(msg).setCancelable(false).show()
        Thread { try { work() } catch (e: Exception) { ui.post { toast("Hata: ${e.message}") } } finally { ui.post { d.dismiss() } } }.start()
    }

    private fun list(): List<JSONObject> = (0 until items.length()).map { items.getJSONObject(it) }

    private fun showList() {
        val c = col()
        val head = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        head.addView(tv("🔓 Kasa", 24f, bold = true), LinearLayout.LayoutParams(0, -2, 1f))
        head.addView(btn("⋯", false) { menu() }, LinearLayout.LayoutParams(dp(56), dp(44)))
        c.add(head, 0)
        val search = input("Ara (başlık, kullanıcı adı)", value = query); c.add(search, 14)
        c.add(btn("+ Yeni kayıt") { edit(null) })
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }; c.add(box, 6)
        fun fill() {
            box.removeAllViews()
            val q = query.lowercase()
            val L = list().filter { q.isEmpty() || (it.optString("title") + " " + it.optString("user") + " " + it.optString("type")).lowercase().contains(q) }
            if (L.isEmpty()) { box.add(tv(if (items.length() == 0) "Henüz kayıt yok." else "Sonuç yok.", 14f, MUTE), 18); return }
            for (t in TYPES) {
                val g = L.filter { (it.optString("type").takeIf { x -> x in TYPES } ?: "Diğer") == t }.sortedBy { it.optString("title").lowercase() }
                if (g.isEmpty()) continue
                box.add(tv(t.uppercase(), 12f, MUTE, true), 18)
                for (it in g) {
                    val row = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL; setPadding(dp(14), dp(12), dp(14), dp(12))
                        background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(CARD) }
                        addView(tv(it.optString("title"), 16f, bold = true))
                        val sub = if (it.optString("type") == "Banka / kart" && it.optString("cardNo").isNotEmpty()) "•••• " + it.optString("cardNo").filter { ch -> ch.isDigit() }.takeLast(4) else it.optString("user")
                        if (sub.isNotEmpty()) addView(tv(sub, 13f, MUTE))
                        setOnClickListener { _ -> detail(it) }
                    }
                    box.add(row, 6)
                }
            }
        }
        search.addTextChangedListener(object : TextWatcher {
            override fun afterTextChanged(s: Editable?) { query = s.toString(); fill() }
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        fill()
        c.add(tv("Kayıtlar yalnızca bu telefonda, şifreli durur. Uygulamadan çıkınca kasa kendiliğinden kilitlenir. Yedek için ⋯ menüsünden şifreli yedek alın.", 12f, MUTE), 22)
        screen(c)
    }

    private fun copy(label: String, v: String) {
        val cm = getSystemService(ClipboardManager::class.java)
        val clip = ClipData.newPlainText(label, v)
        if (Build.VERSION.SDK_INT >= 24) clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
        cm.setPrimaryClip(clip)
        toast("$label kopyalandı (45 sn sonra silinir)")
        ui.postDelayed({ try { if (cm.primaryClip?.getItemAt(0)?.text == v) { if (Build.VERSION.SDK_INT >= 28) cm.clearPrimaryClip() else cm.setPrimaryClip(ClipData.newPlainText("", "")) } } catch (_: Exception) { } }, 45_000)
    }

    private fun fieldsOf(o: JSONObject): List<Triple<String, String, Boolean>> {
        val f = ArrayList<Triple<String, String, Boolean>>()
        if (o.optString("type") == "Banka / kart") {
            f += Triple("Kart sahibi", o.optString("holder"), false); f += Triple("Kart numarası", o.optString("cardNo"), true)
            f += Triple("Son kullanma", o.optString("exp"), false); f += Triple("CVV", o.optString("cvv"), true)
        }
        f += Triple("Kullanıcı adı / e-posta", o.optString("user"), false); f += Triple("Şifre", o.optString("pass"), true)
        f += Triple("Adres / uygulama", o.optString("url"), false); f += Triple("Not", o.optString("note"), false)
        return f.filter { it.second.isNotEmpty() }
    }

    private fun detail(o: JSONObject) {
        val c = col()
        c.add(tv(o.optString("title"), 22f, bold = true), 0)
        c.add(tv(o.optString("type"), 13f, MUTE), 2)
        for ((label, value, secret) in fieldsOf(o)) {
            val box = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL; setPadding(dp(14), dp(10), dp(14), dp(10))
                background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(CARD) }
            }
            box.addView(tv(label, 12f, MUTE))
            val v = tv(if (secret) "••••••••" else value, 17f).apply { setTextIsSelectable(!secret) }
            box.addView(v)
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            if (secret) row.addView(btn("Göster", false) { v.text = if (v.text == value) "••••••••" else value }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { rightMargin = dp(8); topMargin = dp(6) })
            row.addView(btn("Kopyala", false) { copy(label, value) }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { topMargin = dp(6) })
            box.addView(row)
            c.add(box, 10)
        }
        c.add(btn("Düzenle") { edit(o) }, 18)
        c.add(btn("Sil", false) {
            AlertDialog.Builder(this).setTitle("Kayıt silinsin mi?").setMessage("“${o.optString("title")}” kasadan kalıcı olarak silinecek.")
                .setPositiveButton("Sil") { _, _ ->
                    val n = JSONArray(); list().filter { it.optString("id") != o.optString("id") }.forEach { n.put(it) }
                    items = n; save(); toast("Silindi"); showList()
                }.setNegativeButton("Vazgeç", null).show()
        })
        c.add(btn("← Listeye dön", false) { showList() })
        screen(c)
    }

    private fun genPass(): String {
        val a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*?-_"
        val r = SecureRandom(); return (1..18).map { a[r.nextInt(a.length)] }.joinToString("")
    }

    private fun edit(o: JSONObject?) {
        val c = col()
        c.add(tv(if (o == null) "Yeni kayıt" else "Düzenle", 22f, bold = true), 0)
        val sp = Spinner(this).apply {
            adapter = ArrayAdapter(this@VaultActivity, android.R.layout.simple_spinner_dropdown_item, TYPES)
            setSelection(maxOf(0, TYPES.indexOf(o?.optString("type") ?: "Sosyal medya")))
            background = GradientDrawable().apply { cornerRadius = dp(10).toFloat(); setColor(Color.parseColor("#DDDDDD")) }
        }
        c.add(sp, 14)
        val title = input("Başlık (ör. Instagram, Woori Bank)", value = o?.optString("title") ?: ""); c.add(title)
        val card = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val holder = input("Kart sahibi", value = o?.optString("holder") ?: "")
        val cardNo = input("Kart numarası", value = o?.optString("cardNo") ?: "", type = InputType.TYPE_CLASS_NUMBER)
        val exp = input("Son kullanma (AA/YY)", value = o?.optString("exp") ?: "")
        val cvv = input("CVV (isteğe bağlı)", true, o?.optString("cvv") ?: "")
        card.add(holder, 0); card.add(cardNo); card.add(exp); card.add(cvv)
        c.add(card, 10)
        val user = input("Kullanıcı adı / e-posta", value = o?.optString("user") ?: ""); c.add(user)
        val pass = input("Şifre", true, o?.optString("pass") ?: ""); c.add(pass)
        val pr = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        pr.addView(btn("Göster", false) {
            val vis = pass.inputType and InputType.TYPE_TEXT_VARIATION_PASSWORD == 0
            pass.inputType = if (vis) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            pass.setSelection(pass.text.length)
        }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { rightMargin = dp(8) })
        pr.addView(btn("Güçlü şifre üret", false) { pass.setText(genPass()); pass.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD }, LinearLayout.LayoutParams(0, dp(40), 1f))
        c.add(pr, 6)
        val url = input("Adres / uygulama (isteğe bağlı)", value = o?.optString("url") ?: ""); c.add(url)
        val note = input("Not (isteğe bağlı)", value = o?.optString("note") ?: "", type = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE); c.add(note)
        fun sync() { card.visibility = if (TYPES[sp.selectedItemPosition] == "Banka / kart") View.VISIBLE else View.GONE }
        sp.onItemSelectedListener = object : android.widget.AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: android.widget.AdapterView<*>?, v: View?, i: Int, id: Long) = sync()
            override fun onNothingSelected(p: android.widget.AdapterView<*>?) {}
        }
        sync()
        c.add(btn("Kaydet") {
            if (title.text.isBlank()) { toast("Başlık gerekli"); return@btn }
            val isCard = TYPES[sp.selectedItemPosition] == "Banka / kart"
            val n = JSONObject().put("id", o?.optString("id") ?: System.currentTimeMillis().toString())
                .put("type", TYPES[sp.selectedItemPosition]).put("title", title.text.toString().trim())
                .put("user", user.text.toString().trim()).put("pass", pass.text.toString())
                .put("url", url.text.toString().trim()).put("note", note.text.toString().trim())
                .put("updated", System.currentTimeMillis())
            if (isCard) n.put("holder", holder.text.toString().trim()).put("cardNo", cardNo.text.toString().trim()).put("exp", exp.text.toString().trim()).put("cvv", cvv.text.toString())
            val arr = JSONArray(); var put = false
            for (x in list()) if (x.optString("id") == n.optString("id")) { arr.put(n); put = true } else arr.put(x)
            if (!put) arr.put(n)
            items = arr; save(); toast("Kaydedildi"); detail(n)
        }, 18)
        c.add(btn("Vazgeç", false) { if (o == null) showList() else detail(o) })
        screen(c)
    }

    private fun menu() {
        val opts = ArrayList<Pair<String, () -> Unit>>()
        if (bioAvailable()) opts += if (bioEnabled()) ("Parmak iziyle açmayı kapat" to { disableBio(); toast("Kapatıldı") }) else ("Parmak iziyle açmayı etkinleştir" to { enableBio() })
        opts += "Şifreli yedek al (dosyaya kaydet)" to {
            external = true
            startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/octet-stream")
                .putExtra(Intent.EXTRA_TITLE, "kasa-yedek-${java.text.SimpleDateFormat("yyyyMMdd", java.util.Locale.US).format(java.util.Date())}.bjkvault"), RC_EXPORT)
        }
        opts += "Yedekten geri yükle" to {
            external = true
            startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), RC_IMPORT)
        }
        opts += "Ana şifreyi değiştir" to { changeMaster() }
        opts += "Kilitle ve çık" to { key = null; finish() }
        AlertDialog.Builder(this).setItems(opts.map { it.first }.toTypedArray()) { _, i -> opts[i].second() }.show()
    }

    private fun changeMaster() {
        val c = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(8), dp(18), 0) }
        val a = input("Yeni ana şifre", true); val b = input("Yeni ana şifre (tekrar)", true)
        c.add(a, 0); c.add(b)
        AlertDialog.Builder(this).setTitle("Ana şifreyi değiştir").setView(c).setPositiveButton("Değiştir") { _, _ ->
            val x = a.text.toString()
            if (x.length < 8 || x != b.text.toString()) { toast("Şifreler en az 8 karakter ve aynı olmalı"); return@setPositiveButton }
            busy("Güncelleniyor…") {
                val salt = rnd(16); val k = derive(x.toCharArray(), salt, ITER)
                file().writeText(JSONObject().put("salt", b64(salt)).put("iter", ITER).toString())
                key = k; save()
                ui.post { disableBio(); toast("Ana şifre değişti. Parmak izini yeniden etkinleştirebilirsiniz.") }
            }
        }.setNegativeButton("Vazgeç", null).show()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        val uri = data?.data
        if (resultCode != RESULT_OK || uri == null) return
        if (requestCode == RC_EXPORT) {
            try { contentResolver.openOutputStream(uri)?.use { it.write(file().readBytes()) }; toast("Şifreli yedek kaydedildi. Ana şifreniz olmadan açılamaz.") }
            catch (e: Exception) { toast("Yedek kaydedilemedi") }
        } else if (requestCode == RC_IMPORT) {
            val txt = try { contentResolver.openInputStream(uri)?.use { String(it.readBytes()) } } catch (e: Exception) { null }
            val m = try { JSONObject(txt ?: "") } catch (e: Exception) { null }
            if (m == null || !m.has("salt") || !m.has("ct")) { toast("Bu bir kasa yedeği değil"); return }
            val p = input("Yedeğin ana şifresi", true)
            val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(8), dp(18), 0); addView(p) }
            AlertDialog.Builder(this).setTitle("Yedekten geri yükle").setMessage("Yedekteki kayıtlar mevcut kayıtlarla birleştirilecek.").setView(box)
                .setPositiveButton("Yükle") { _, _ ->
                    val pw = p.text.toString()
                    busy("Açılıyor…") {
                        val k = derive(pw.toCharArray(), unb64(m.getString("salt")), m.optInt("iter", ITER))
                        val arr = try { JSONObject(String(open(k, unb64(m.getString("iv")), unb64(m.getString("ct"))))).getJSONArray("items") } catch (e: Exception) { null }
                        ui.post {
                            if (arr == null) { toast("Yedeğin ana şifresi yanlış"); return@post }
                            val ids = list().map { it.optString("id") }.toMutableSet(); var added = 0
                            for (i in 0 until arr.length()) { val x = arr.getJSONObject(i); if (ids.add(x.optString("id"))) { items.put(x); added++ } }
                            save(); toast("$added kayıt eklendi"); showList()
                        }
                    }
                }.setNegativeButton("Vazgeç", null).show()
        }
    }
}
