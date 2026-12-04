import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';

export async function choosePhoto(max, limit) {
  const response = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], selectionLimit: 1, quality: 1, allowsMultipleSelection: false,
  });
  if (response.canceled) return null;
  const asset = response.assets[0];
  for (const [widthLimit, compress] of [[max, .74], [Math.round(max * .65), .52]]) {
    const context = ImageManipulator.manipulate(asset.uri);
    if (Math.max(asset.width, asset.height) > widthLimit) {
      // Keep aspect ratio and do not upscale smaller images.
      context.resize(asset.width >= asset.height ? { width: widthLimit } : { height: widthLimit });
    }
    const result = await context.renderAsync();
    const saved = await result.saveAsync({ base64: true, compress, format: SaveFormat.JPEG });
    try {
      if (saved.base64 && saved.base64.length <= limit) return saved;
    } finally {
      try { new File(saved.uri).delete(); } catch {}
      result.release();
      context.release();
    }
  }
  throw new Error('This photo is too large. Choose a smaller photo.');
}

export function tempAudio(base64, mime) {
  const ext = /webm/i.test(mime) ? 'webm' : /ogg/i.test(mime) ? 'ogg' : /wav/i.test(mime) ? 'wav' : /aac/i.test(mime) ? 'aac' : 'm4a';
  const file = new File(Paths.cache, `wt-voice-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
  file.create();
  try { file.write(base64, { encoding: 'base64' }); }
  catch (error) { file.delete(); throw error; }
  return file;
}

export function removeVoiceCache() {
  try {
    for (const file of Paths.cache.list()) {
      if (file instanceof File && file.name.startsWith('wt-voice-')) file.delete();
    }
  } catch {}
}
