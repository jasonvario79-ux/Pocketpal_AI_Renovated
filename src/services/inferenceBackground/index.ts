import {NativeEventEmitter, NativeModules, Platform} from 'react-native';

type InferenceBackgroundNativeModule = {
  start: () => Promise<boolean>;
  stop: () => void;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
};

const nativeModule = NativeModules.InferenceBackground as
  | InferenceBackgroundNativeModule
  | undefined;

const emitter =
  Platform.OS === 'android' && nativeModule
    ? new NativeEventEmitter(nativeModule)
    : undefined;

export async function startBackgroundInference(): Promise<void> {
  if (Platform.OS !== 'android' || !nativeModule) {
    return;
  }
  await nativeModule.start();
}

export function stopBackgroundInference(): void {
  if (Platform.OS === 'android') {
    nativeModule?.stop();
  }
}

export function addInferenceStopListener(
  listener: () => void,
): {remove: () => void} | undefined {
  return emitter?.addListener('InferenceStopRequested', listener);
}
