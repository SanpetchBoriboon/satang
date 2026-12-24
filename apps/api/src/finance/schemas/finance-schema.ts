import { Schema, type SchemaDefinition } from 'mongoose';

type SharedSchema = {
  safeParse(value: unknown):
    | { success: true }
    | { success: false; error: { issues: { path: (string | number)[]; message: string }[] } };
};

export function financeSchema(fields: SchemaDefinition, validator: SharedSchema, withId = true): Schema {
  const schema = new Schema(
    {
      userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
      ...fields,
    },
    { timestamps: true, id: false, strict: 'throw', optimisticConcurrency: true },
  );
  schema.pre('validate', function () {
    const result = validator.safeParse(this.toObject({ depopulate: true }));
    if (!result.success) {
      for (const issue of result.error.issues) {
        this.invalidate(issue.path.join('.') || 'document', issue.message);
      }
    }
  });
  // Cross-field rules must still run when a caller disables Mongoose's default save validation.
  schema.pre('save', async function () {
    await this.validate();
  });
  const rejectUnvalidatedWrite = () => {
    throw new Error('Finance writes must use validated document.save() or insertMany()');
  };
  schema.pre('updateOne', { document: true, query: true }, rejectUnvalidatedWrite);
  schema.pre(['updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace'], rejectUnvalidatedWrite);
  schema.pre('bulkWrite', rejectUnvalidatedWrite);
  schema.pre('insertMany', function (next, _documents, options) {
    if (options?.lean) return next(new Error('Finance insertMany() requires validation'));
    next();
  });
  if (withId) schema.index({ userId: 1, id: 1 }, { unique: true });
  return schema;
}

export const domainId = { type: String, required: true };
