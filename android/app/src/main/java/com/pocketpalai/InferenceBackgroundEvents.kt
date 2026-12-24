package com.pocketpal

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.lang.ref.WeakReference

/** Small bridge for notification-originated stop requests. */
internal object InferenceBackgroundEvents {
    @Volatile
    private var contextRef: WeakReference<ReactApplicationContext>? = null

    fun attach(context: ReactApplicationContext) {
        contextRef = WeakReference(context)
    }

    fun detach(context: ReactApplicationContext) {
        if (contextRef?.get() === context) {
            contextRef = null
        }
    }

    fun emitStopRequested() {
        val context = contextRef?.get() ?: return
        try {
            context
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_STOP_REQUESTED, null)
        } catch (_: Exception) {
            // The service can still stop cleanly if the JS runtime is unavailable.
        }
    }

    const val EVENT_STOP_REQUESTED = "InferenceStopRequested"
}
