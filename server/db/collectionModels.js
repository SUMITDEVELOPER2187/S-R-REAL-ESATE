import mongoose from 'mongoose';

function createEntityModel(modelName, collectionName) {
  const schema = new mongoose.Schema(
    {
      id: { type: String },
    },
    {
      strict: false,
      collection: collectionName,
      timestamps: false,
    },
  );
  schema.index({ id: 1 }, { unique: true, sparse: true });
  return mongoose.models[modelName] || mongoose.model(modelName, schema);
}

const pricingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
  },
  {
    strict: false,
    collection: 'pricing_configs',
    timestamps: true,
  },
);

export const UserModel = createEntityModel('UserEntity', 'users');
export const PropertyModel = createEntityModel('PropertyEntity', 'properties');
export const FavoriteModel = createEntityModel('FavoriteEntity', 'favorites');
export const ActivityModel = createEntityModel('ActivityEntity', 'activities');
export const NotificationModel = createEntityModel('NotificationEntity', 'notifications');
export const ContactModel = createEntityModel('ContactEntity', 'contacts');
export const SubscriptionRequestModel = createEntityModel('SubscriptionRequestEntity', 'subscription_requests');
export const PricingConfigModel = mongoose.models.PricingConfig || mongoose.model('PricingConfig', pricingSchema);
