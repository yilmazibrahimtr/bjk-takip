import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';

export function compareWidgets(oldData, newData) {
  for (const item of [oldData,newData]) {
    if (typeof item?.updated !== "string" || !Number.isFinite(Date.parse(item.updated))) throw Error("Güncelleme tarihi eksik");
    for (const sport of ['futbol','basketbol']) {
      if (!Array.isArray(item?.[sport]?.results)) throw Error('Eksik spor sonuçları');
    }
  }
  if (!isDeepStrictEqual(oldData,newData)) throw Error('Widget çıktıları farklı');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files=process.argv.slice(2);
  if (files.length !== 2) throw Error('Eski ve yeni widget JSON dosyası gerekli');
  const data=files.map(file=>{
    try { return JSON.parse(readFileSync(file,'utf8')); }
    catch { throw Error('Widget dosyası okunamadı'); }
  });
  compareWidgets(...data);
  console.log('İki widget çıktısı aynı. Kaynak güncelliğini ayrıca kontrol edin.');
}
