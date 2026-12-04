(function (root) {
  'use strict';

  let sending = false;
  const toBase64 = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  async function save(blob, filename) {
    const channel = root.TamgaLocalFiles;
    if (!channel) throw Error('Dosya kaydetmek için Android System WebView’u güncelle.');
    if (sending) throw Error('Önce açık dosya işlemini bitir.');
    const name = String(filename).replace(/[\x00-\x1f\x7f/\\]/g, '_').trim().slice(0, 180);
    const send = (value, timeout = 30000) => new Promise((resolve, reject) => {
      const timer = timeout && setTimeout(() => {
        channel.onmessage = null;
        reject(Error('Android dosya işlemi zaman aşımına uğradı.'));
      }, timeout);
      channel.onmessage = ({ data }) => {
        clearTimeout(timer);
        channel.onmessage = null;
        if (data.startsWith('error:')) reject(Error(data.slice(6)));
        else resolve(data);
      };
      channel.postMessage(value);
    });
    sending = true;
    try {
      const backup = /^TAMGA-YEREL-[0-9TZ-]{10,40}\.tamgayerel$/.test(name);
      await send(`${backup ? 'backup' : 'begin'}:${blob.size}`);
      const chunk = 256 * 1024;
      for (let offset = 0; offset < blob.size; offset += chunk) {
        await send(`part:${await toBase64(blob.slice(offset, offset + chunk))}`);
      }
      return await send(`save:${name || 'TAMGA-belge'}`, 0);
    } catch (error) {
      channel.postMessage('reset');
      throw error;
    } finally {
      sending = false;
    }
  }

  root.TAMGA ||= {};
  root.TAMGA.localDownloads = save;
})(globalThis);
