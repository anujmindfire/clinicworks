import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type NonAttribute,
  type Sequelize,
} from 'sequelize';
import {
  documentTypes,
  processingStatus,
  type DocumentType,
  type ProcessingStatus,
} from '../constants/clinical';
import type { ExtractResultModel } from './extractResult';
import type { ProcessingAttemptModel } from './processingAttempt';

export class DocumentModel extends Model<
  InferAttributes<DocumentModel>,
  InferCreationAttributes<DocumentModel>
> {
  declare id: CreationOptional<string>;
  declare originalFilename: string;
  declare filePath: string;
  declare contentType: string;
  declare fileSize: number;
  declare documentType: CreationOptional<DocumentType | null>;
  declare processedBy: CreationOptional<string>;
  declare dateProcessed: CreationOptional<Date | null>;
  declare processingStatus: CreationOptional<ProcessingStatus>;
  declare confidenceScore: CreationOptional<number | null>;
  declare errorMessage: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare extractedResult?: NonAttribute<ExtractResultModel | null>;
  declare processingAttempts?: NonAttribute<ProcessingAttemptModel[]>;
}

export const initDocumentModel = (sequelize: Sequelize): typeof DocumentModel => {
  DocumentModel.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      originalFilename: {
        type: DataTypes.STRING(255),
        allowNull: false,
        field: 'original_filename',
      },
      filePath: {
        type: DataTypes.TEXT,
        allowNull: false,
        field: 'file_path',
      },
      contentType: {
        type: DataTypes.STRING(100),
        allowNull: false,
        field: 'content_type',
      },
      fileSize: {
        type: DataTypes.BIGINT,
        allowNull: false,
        field: 'file_size',
        validate: {
          min: 1,
        },
      },
      documentType: {
        type: DataTypes.STRING(16),
        allowNull: true,
        defaultValue: null,
        field: 'document_type',
        validate: {
          isIn: [Object.values(documentTypes)],
        },
      },
      processedBy: {
        type: DataTypes.STRING(120),
        allowNull: false,
        defaultValue: 'User',
        field: 'processed_by',
      },
      dateProcessed: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
        field: 'date_processed',
      },
      processingStatus: {
        type: DataTypes.STRING(32),
        allowNull: false,
        defaultValue: processingStatus.pending,
        field: 'processing_status',
        validate: {
          isIn: [Object.values(processingStatus)],
        },
      },
      confidenceScore: {
        type: DataTypes.DECIMAL(4, 3),
        allowNull: true,
        field: 'confidence_score',
        validate: {
          min: 0,
          max: 1,
        },
      },
      errorMessage: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'error_message',
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'created_at',
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'updated_at',
      },
    },
    {
      sequelize,
      modelName: 'Document',
      tableName: 'documents',
      underscored: true,
      timestamps: true,
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      indexes: [
        { name: 'idx_documents_processing_status', fields: ['processing_status'] },
        { name: 'idx_documents_created_at', fields: ['created_at'] },
      ],
    },
  );

  return DocumentModel;
};
