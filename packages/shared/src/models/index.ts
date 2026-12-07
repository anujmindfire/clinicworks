import type { Sequelize } from 'sequelize';
import { DocumentModel, initDocumentModel } from './documents';
import { ExtractResultModel, initExtractResultModel } from './extractResult';
import { ProcessingAttemptModel, initProcessingAttemptModel } from './processingAttempt';

export interface ClinicWorksModels {
  Document: typeof DocumentModel;
  ExtractResult: typeof ExtractResultModel;
  ProcessingAttempt: typeof ProcessingAttemptModel;
}

export const initModels = (sequelize: Sequelize): ClinicWorksModels => {
  const Document = initDocumentModel(sequelize);
  const ExtractResult = initExtractResultModel(sequelize);
  const ProcessingAttempt = initProcessingAttemptModel(sequelize);

  if (!Document.associations.extractedResult) {
    Document.hasOne(ExtractResult, {
      foreignKey: 'documentId',
      as: 'extractedResult',
      onDelete: 'CASCADE',
    });
  }

  if (!ExtractResult.associations.document) {
    ExtractResult.belongsTo(Document, {
      foreignKey: 'documentId',
      as: 'document',
    });
  }

  if (!Document.associations.processingAttempts) {
    Document.hasMany(ProcessingAttempt, {
      foreignKey: 'documentId',
      as: 'processingAttempts',
      onDelete: 'CASCADE',
    });
  }

  if (!ProcessingAttempt.associations.document) {
    ProcessingAttempt.belongsTo(Document, {
      foreignKey: 'documentId',
      as: 'document',
    });
  }

  return {
    Document,
    ExtractResult,
    ProcessingAttempt,
  };
};

export { DocumentModel, ExtractResultModel, ProcessingAttemptModel };
