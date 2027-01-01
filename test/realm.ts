// structuredClone はNode本体のUint8Arrayを返すが、jsdom環境のものとは別物で、Dexieが型を見分けられない。
// 1つにそろえる。Dexieが読み込み時に型を覚えるため、setup.ts の先頭で読み込む。
globalThis.Uint8Array = structuredClone(new Uint8Array()).constructor as Uint8ArrayConstructor;
