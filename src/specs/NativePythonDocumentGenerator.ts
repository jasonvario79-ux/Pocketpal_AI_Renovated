import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/** Android-only Chaquopy bridge. Nullable lookup keeps iOS source builds loadable. */
export interface Spec extends TurboModule {
  generateDocument(requestJson: string): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('PythonDocumentGenerator');
