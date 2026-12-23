import {DocumentGeneratorEngine} from '../DocumentGeneratorEngine';
import * as documentService from '../../pythonDocumentGenerator';

jest.mock('../../pythonDocumentGenerator', () => ({
  generateDocument: jest.fn(),
}));

describe('DocumentGeneratorEngine', () => {
  const engine = new DocumentGeneratorEngine();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a DOCX by default and returns a document result', async () => {
    jest.spyOn(documentService, 'generateDocument').mockResolvedValue({
      title: 'Hydrology report',
      file_name: 'hydrology_report.docx',
      file_path: '/app/documents/hydrology_report.docx',
      format: 'docx',
      mime_type:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size_bytes: 2048,
    });

    const result = await engine.execute({
      title: 'Hydrology report',
      content: '# Introduction\nA report.',
    });

    expect(documentService.generateDocument).toHaveBeenCalledWith({
      title: 'Hydrology report',
      content: '# Introduction\nA report.',
      format: 'docx',
      filename: undefined,
      author: undefined,
    });
    expect(result).toMatchObject({
      type: 'document',
      title: 'Hydrology report',
      fileName: 'hydrology_report.docx',
      format: 'docx',
      sizeBytes: 2048,
    });
  });

  it('rejects empty title or content without calling Python', async () => {
    expect((await engine.execute({content: 'body'})).type).toBe('error');
    expect(
      (await engine.execute({title: 'Report', content: '  '})).type,
    ).toBe('error');
    expect(documentService.generateDocument).not.toHaveBeenCalled();
  });

  it('rejects oversized content', async () => {
    const result = await engine.execute({
      title: 'Report',
      content: 'x'.repeat(60001),
    });
    expect(result).toMatchObject({type: 'error'});
    expect(documentService.generateDocument).not.toHaveBeenCalled();
  });
});
