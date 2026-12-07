import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { hba1cClassification, type HbA1cClassification } from '../constants/clinical';
import type { ExtractionMetadata } from '../types/index';
import type { DocumentModel } from './documents';

export class ExtractResultModel extends Model<
  InferAttributes<ExtractResultModel>,
  InferCreationAttributes<ExtractResultModel>
> {
  declare id: CreationOptional<string>;
  declare documentId: ForeignKey<DocumentModel['id']>;
  declare patientAge: CreationOptional<number | null>;
  declare systolic: CreationOptional<number | null>;
  declare diastolic: CreationOptional<number | null>;
  declare bpMeasurementDate: CreationOptional<string | null>;
  declare hba1cValue: CreationOptional<number | null>;
  declare hba1cMeasurementDate: CreationOptional<string | null>;
  declare hba1cClassification: CreationOptional<HbA1cClassification | null>;
  declare extractionMetadata: CreationOptional<ExtractionMetadata | null>;
  declare createdAt: CreationOptional<Date>;
}

export const initExtractResultModel = (sequelize: Sequelize): typeof ExtractResultModel => {
  ExtractResultModel.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      documentId: {
        type: DataTypes.UUID,
        allowNull: false,
        unique: true,
        field: 'document_id',
        references: {
          model: 'documents',
          key: 'id',
        },
        onDelete: 'CASCADE',
      },
      patientAge: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'patient_age',
        validate: {
          min: 0,
          max: 150,
        },
      },
      systolic: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: {
          min: 50,
          max: 300,
        },
      },
      diastolic: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: {
          min: 30,
          max: 200,
        },
      },
      bpMeasurementDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: 'bp_measurement_date',
      },
      hba1cValue: {
        type: DataTypes.DECIMAL(4, 2),
        allowNull: true,
        field: 'hba1c_value',
        validate: {
          min: 2.0,
          max: 25.0,
        },
      },
      hba1cMeasurementDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        field: 'hba1c_measurement_date',
      },
      hba1cClassification: {
        type: DataTypes.STRING(32),
        allowNull: true,
        field: 'hba1c_classification',
        validate: {
          isIn: [Object.values(hba1cClassification)],
        },
      },
      extractionMetadata: {
        type: DataTypes.JSONB,
        allowNull: true,
        field: 'extraction_metadata',
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
        field: 'created_at',
      },
    },
    {
      sequelize,
      modelName: 'ExtractResult',
      tableName: 'extracted_results',
      underscored: true,
      timestamps: true,
      createdAt: 'createdAt',
      updatedAt: false,
      indexes: [
        { name: 'idx_extracted_results_document_id', fields: ['document_id'] },
        { name: 'idx_extracted_results_hba1c_classification', fields: ['hba1c_classification'] },
      ],
    },
  );

  return ExtractResultModel;
};
