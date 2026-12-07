import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { processingStatus, type ProcessingStatus } from '../constants/clinical';
import type { DocumentModel } from './documents';

export class ProcessingAttemptModel extends Model<
  InferAttributes<ProcessingAttemptModel>,
  InferCreationAttributes<ProcessingAttemptModel>
> {
  declare id: CreationOptional<string>;
  declare documentId: ForeignKey<DocumentModel['id']>;
  declare attemptNumber: number;
  declare status: ProcessingStatus;
  declare confidenceScore: CreationOptional<number | null>;
  declare errorMessage: CreationOptional<string | null>;
  declare startedAt: CreationOptional<Date>;
  declare completedAt: CreationOptional<Date | null>;
}

export const initProcessingAttemptModel = (sequelize: Sequelize): typeof ProcessingAttemptModel => {
  ProcessingAttemptModel.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      documentId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'document_id',
        references: {
          model: 'documents',
          key: 'id',
        },
        onDelete: 'CASCADE',
      },
      attemptNumber: {
        type: DataTypes.INTEGER,
        allowNull: false,
        field: 'attempt_number',
        validate: {
          min: 1,
        },
      },
      status: {
        type: DataTypes.STRING(32),
        allowNull: false,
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
      startedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'started_at',
      },
      completedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'completed_at',
      },
    },
    {
      sequelize,
      modelName: 'ProcessingAttempt',
      tableName: 'processing_attempts',
      underscored: true,
      timestamps: false,
      indexes: [
        {
          name: 'uq_processing_attempts_doc_attempt',
          unique: true,
          fields: ['document_id', 'attempt_number'],
        },
      ],
    },
  );

  return ProcessingAttemptModel;
};
