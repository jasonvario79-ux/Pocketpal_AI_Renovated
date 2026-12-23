import React from 'react';

import {GeneratedDocumentBubble} from '../../components/GeneratedDocumentBubble';
import type {TalentUI} from './TalentUIRegistry';
import type {TalentResult} from './types';

export class DocumentGeneratorTalentUI implements TalentUI {
  readonly name = 'document_generator';

  renderResult(result: TalentResult): React.ReactNode {
    if (result.type !== 'document') {
      return null;
    }
    return (
      <GeneratedDocumentBubble
        title={result.title}
        fileName={result.fileName}
        filePath={result.filePath}
        format={result.format}
        mimeType={result.mimeType}
        sizeBytes={result.sizeBytes}
      />
    );
  }
}
