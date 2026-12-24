import {
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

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
  if (Number(Platform.Version) >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    const alreadyGranted = await PermissionsAndroid.check(permission);
    const result = alreadyGranted
      ? PermissionsAndroid.RESULTS.GRANTED
      : await PermissionsAndroid.request(permission);
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      throw new Error(
        'Allow notifications so the background generation Stop control stays available.',
      );
    }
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
