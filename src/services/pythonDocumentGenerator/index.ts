import {Platform} from 'react-native';

import NativePythonDocumentGenerator from '../../specs/NativePythonDocumentGenerator';

export type DocumentFormat = 'docx' | 'pdf' | 'md' | 'txt';

export interface DocumentRequest {
  title: string;
  content: string;
  format?: DocumentFormat;
  filename?: string;
  author?: string;
}

export interface GeneratedDocument {
  title: string;
  file_name: string;
  file_path: string;
  format: DocumentFormat;
  mime_type: string;
  size_bytes: number;
}

export const generateDocument = async (
  request: DocumentRequest,
): Promise<GeneratedDocument> => {
  if (Platform.OS !== 'android' || !NativePythonDocumentGenerator) {
    throw new Error(
      'The embedded Python document generator is available in the Android build only.',
    );
  }

  const raw = await NativePythonDocumentGenerator.generateDocument(
    JSON.stringify(request),
  );
  let result: GeneratedDocument;
  try {
    result = JSON.parse(raw) as GeneratedDocument;
  } catch {
    throw new Error('The document generator returned an invalid response.');
  }

  if (
    !result.file_path ||
    !result.file_name ||
    !result.mime_type ||
    !Number.isFinite(result.size_bytes)
  ) {
    throw new Error('The document generator did not return a valid file.');
  }
  return result;
};
