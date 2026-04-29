function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to read selected image.'));
    };
    img.src = objectUrl;
  });
}

export async function optimizePropertyUploadImage(file) {
  const source = await loadImageElement(file);
  const minWidth = 1200;
  const minHeight = 675;
  if (source.width < minWidth || source.height < minHeight) {
    throw new Error(`Image must be at least ${minWidth}x${minHeight}px.`);
  }
  const targetWidth = 1280;
  const targetHeight = 720;
  const sourceRatio = source.width / source.height;
  const targetRatio = targetWidth / targetHeight;
  let cropWidth = source.width;
  let cropHeight = source.height;
  if (sourceRatio > targetRatio) {
    cropWidth = Math.round(source.height * targetRatio);
  } else {
    cropHeight = Math.round(source.width / targetRatio);
  }
  const cropX = Math.max(0, Math.round((source.width - cropWidth) / 2));
  const cropY = Math.max(0, Math.round((source.height - cropHeight) / 2));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to process image right now.');
  ctx.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, targetWidth, targetHeight);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  const estimatedBytes = Math.round((dataUrl.length * 3) / 4);
  return { dataUrl, width: targetWidth, height: targetHeight, estimatedBytes };
}
