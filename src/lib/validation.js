const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^[0-9+\-\s()]{7,16}$/;

export function isValidEmail(email = '') {
  return emailRegex.test(String(email).trim());
}

export function validateAuthForm(mode, form) {
  const errors = {};
  const email = String(form.email || '').trim();
  const password = String(form.password || '');
  if (!emailRegex.test(email)) errors.email = 'Enter a valid email address.';
  if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
  if (mode === 'register') {
    const name = String(form.name || '').trim();
    if (name.length < 2) errors.name = 'Full name must be at least 2 characters.';
    if (form.phone && !phoneRegex.test(String(form.phone).trim())) {
      errors.phone = 'Enter a valid phone number.';
    }
  }
  return errors;
}

export function validateContactForm(form) {
  const errors = {};
  const name = String(form.name || '').trim();
  const email = String(form.email || '').trim();
  const message = String(form.message || '').trim();
  const phone = String(form.phone || '').trim();
  if (name.length < 2) errors.name = 'Name is required.';
  if (!emailRegex.test(email)) errors.email = 'Valid email is required.';
  if (phone && !phoneRegex.test(phone)) errors.phone = 'Enter a valid phone number.';
  if (message.length < 12) errors.message = 'Message must be at least 12 characters.';
  return errors;
}

export function validatePropertyPayload(payload) {
  const errors = {};
  const title = String(payload.title || '').trim();
  const city = String(payload.city || '').trim();
  const price = Number(payload.price);
  const area = Number(payload.areaSqft);
  const beds = Number(payload.bedrooms);
  const baths = Number(payload.bathrooms);
  const description = String(payload.description || '').trim();
  if (title.length < 5) errors.title = 'Title must be at least 5 characters.';
  if (city.length < 2) errors.city = 'City is required.';
  if (!Number.isFinite(price) || price <= 0) errors.price = 'Price must be greater than zero.';
  if (!Number.isFinite(area) || area < 100) errors.areaSqft = 'Area must be at least 100 sqft.';
  if (!Number.isFinite(beds) || beds < 1 || beds > 10) errors.bedrooms = 'Bedrooms must be between 1 and 10.';
  if (!Number.isFinite(baths) || baths < 1 || baths > 10) errors.bathrooms = 'Bathrooms must be between 1 and 10.';
  if (description && description.length < 10) errors.description = 'Description must be at least 10 characters if provided.';
  if (
    payload.image
    && !/^https?:\/\/\S+|^\/property-images\/property-\d{2}\.jpg$|^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(String(payload.image).trim())
  ) {
    errors.image = 'Image must be a valid URL, local /property-images path, or uploaded image file.';
  }
  return errors;
}
