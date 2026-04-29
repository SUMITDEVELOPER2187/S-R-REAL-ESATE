import mongoose from 'mongoose';

const appStoreSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'app_store',
  },
);

export const AppStoreModel = mongoose.models.AppStore || mongoose.model('AppStore', appStoreSchema);

