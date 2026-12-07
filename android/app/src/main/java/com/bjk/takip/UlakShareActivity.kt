package com.bjk.takip

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/** Receiving a share opens a form. It never writes the message automatically. */
class UlakShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val source = intent
        if (savedInstanceState == null && source.action == Intent.ACTION_SEND && source.type == "text/plain") {
            val message = source.getCharSequenceExtra(Intent.EXTRA_TEXT)?.take(2_000)?.toString()
            if (!message.isNullOrBlank()) {
                startActivity(Intent(this, UlakActivity::class.java).putExtra(UlakActivity.EXTRA_SHARED_TEXT, message))
            }
        }
        finish()
    }
}
