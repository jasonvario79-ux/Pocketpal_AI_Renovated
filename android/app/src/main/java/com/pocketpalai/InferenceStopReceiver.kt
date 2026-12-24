package com.pocketpal

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** The notification Stop action. It does not launch a new activity or service. */
class InferenceStopReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != InferenceForegroundService.ACTION_STOP) {
            return
        }
        InferenceBackgroundEvents.emitStopRequested()
        context.stopService(Intent(context, InferenceForegroundService::class.java))
    }
}
