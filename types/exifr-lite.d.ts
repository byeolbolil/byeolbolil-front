// exifr의 가벼운 묶음(JPEG와 HEIC의 EXIF만 읽는다)과 전체 묶음(RAW 같은 TIFF 꼴도 읽는다).
// 패키지가 이 경로들의 타입을 따로 두지 않아 패키지의 타입을 쓴다.
declare module "exifr/dist/lite.esm.mjs" {
  import exifr from "exifr"
  export default exifr
}

declare module "exifr/dist/full.esm.mjs" {
  import exifr from "exifr"
  export default exifr
}
