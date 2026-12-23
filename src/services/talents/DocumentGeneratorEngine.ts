import {generateDocument} from '../pythonDocumentGenerator';
import type {DocumentFormat} from '../pythonDocumentGenerator';
import type {
  TalentEngine,
  TalentResult,
  ToolDefinition,
  SystemPromptContext,
} from './types';

const MAX_DOCUMENT_CHARS = 60000;
const FORMATS: DocumentFormat[] = ['docx', 'pdf', 'md', 'txt'];

export class DocumentGeneratorEngine implements TalentEngine {
  readonly name = 'document_generator';
  readonly displayName = 'Document Generator';
  readonly recommendedContextTokens = 1200;

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const title = typeof args.title === 'string' ? args.title.trim() : '';
    const content = typeof args.content === 'string' ? args.content : '';
    const requestedFormat =
      typeof args.format === 'string' ? args.format.toLowerCase() : 'docx';
    const format = FORMATS.includes(requestedFormat as DocumentFormat)
      ? (requestedFormat as DocumentFormat)
      : 'docx';

    if (!title) {
      return {
        type: 'error',
        summary: 'document_generator: a non-empty title is required.',
        errorMessage: 'title is required',
      };
    }
    if (!content.trim()) {
      return {
        type: 'error',
        summary: 'document_generator: document content is empty.',
        errorMessage: 'content is required',
      };
    }
    if (content.length > MAX_DOCUMENT_CHARS) {
      return {
        type: 'error',
        summary:
          'document_generator: content is too long. Split it into smaller documents.',
        errorMessage: `content must be no longer than ${MAX_DOCUMENT_CHARS} characters`,
      };
    }

    try {
      const document = await generateDocument({
        title,
        content,
        format,
        filename: typeof args.filename === 'string' ? args.filename : undefined,
        author: typeof args.author === 'string' ? args.author : undefined,
      });
      return {
        type: 'document',
        title: document.title,
        fileName: document.file_name,
        filePath: document.file_path,
        format,
        mimeType: document.mime_type,
        sizeBytes: document.size_bytes,
        summary: `[DOCUMENT_CREATED] ${document.file_name} (${format.toUpperCase()}, ${document.size_bytes} bytes) was generated and saved on this device. Tell the user the document is ready and use the in-chat file card to share or export it.`,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        type: 'error',
        summary: `document_generator: ${message}`,
        errorMessage: message,
      };
    }
  }

  systemPromptFragment(_ctx: SystemPromptContext): string {
    return (
      'You can create real files on this Android device with document_generator. ' +
      'Use it when the user asks for a Word, PDF, Markdown, or text document. ' +
      'Prepare the complete, polished document body in Markdown, then call the tool once with a concise title and requested format (default to docx). ' +
      'The tool creates a file; never claim success until it returns DOCUMENT_CREATED. ' +
      'This is a document-generation command, not an unrestricted Python console.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'document_generator',
        description:
          'Create a real document file on this Android device using the embedded Python document generator. Supports Microsoft Word DOCX, PDF, Markdown, and plain text. Pass the full document body as Markdown in content; use DOCX unless the user asks for another format. This tool writes only the requested document and does not execute arbitrary Python code.',
        parameters: {
          type: 'object',
          properties: {
            title: {type: 'string', description: 'Document title.'},
            content: {
              type: 'string',
              description:
                'Complete document body in Markdown. Supports headings, paragraphs, bold/italic text, lists, and Markdown tables.',
            },
            format: {
              type: 'string',
              enum: ['docx', 'pdf', 'md', 'txt'],
              description: 'Output format. Defaults to docx.',
            },
            filename: {
              type: 'string',
              description: 'Optional preferred filename without a path.',
            },
            author: {
              type: 'string',
              description: 'Optional document author metadata.',
            },
          },
          required: ['title', 'content'],
          additionalProperties: false,
        },
      },
    };
  }
}
