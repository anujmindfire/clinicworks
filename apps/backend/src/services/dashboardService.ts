import type {
  DashboardSummaryData,
  IDocumentProcessor,
  IDocumentRepository,
} from '@clinicworks/shared';

export class DashboardService {
  private readonly repository: IDocumentRepository;
  private readonly processor: IDocumentProcessor;

  constructor(repository: IDocumentRepository, processor: IDocumentProcessor) {
    this.repository = repository;
    this.processor = processor;
  }

  public getSummary = async (): Promise<DashboardSummaryData> =>
    this.repository.getDashboardSummary({
      provider: this.processor.getProviderName(),
      isMock: this.processor.isMock(),
    });
}
