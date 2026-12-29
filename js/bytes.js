// Model 3D dan data pengenal gerakan disimpan sebagai teks base64 supaya bisa dimuat di hosting mana pun.
export async function bytes(name) {
  const s = atob((await import(`../data/${name}.js`)).default), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}
