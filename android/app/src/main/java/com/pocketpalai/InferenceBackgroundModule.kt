package com.pocketpal

import android.content.Intent
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = InferenceBackgroundModule.NAME)
class InferenceBackgroundModule(
    private val appContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(appContext) {

    init {
        InferenceBackgroundEvents.attach(appContext)
    }

    override fun getName(): String = NAME

    @ReactMethod
    fun start(promise: Promise) {
        try {
            ContextCompat.startForegroundService(
                appContext,
                Intent(appContext, InferenceForegroundService::class.java),
            )
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("INFERENCE_FOREGROUND_START_FAILED", error.message, error)
        }
    }

    @ReactMethod
    fun stop() {
        appContext.stopService(
            Intent(appContext, InferenceForegroundService::class.java),
        )
    }

    // Required by NativeEventEmitter on Android.
    @ReactMethod
    fun addListener(eventName: String) = Unit

    @ReactMethod
    fun removeListeners(count: Double) = Unit

    override fun invalidate() {
        InferenceBackgroundEvents.detach(appContext)
        appContext.stopService(
            Intent(appContext, InferenceForegroundService::class.java),
        )
        super.invalidate()
    }

    companion object {
        const val NAME = "InferenceBackground"
    }
}
