package com.pocketpal

import com.facebook.react.TurboReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.pocketpal.specs.NativePythonDocumentGeneratorSpec

class PythonDocumentGeneratorPackage : TurboReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
    return if (name == NativePythonDocumentGeneratorSpec.NAME) {
      PythonDocumentGeneratorModule(reactContext)
    } else null
  }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider {
    return ReactModuleInfoProvider {
      mapOf(
        NativePythonDocumentGeneratorSpec.NAME to ReactModuleInfo(
          NativePythonDocumentGeneratorSpec.NAME,
          NativePythonDocumentGeneratorSpec.NAME,
          false,
          false,
          false,
          false,
          true
        )
      )
    }
  }
}
