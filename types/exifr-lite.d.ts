// exifr의 가벼운 묶음(JPEG, HEIC, TIFF와 EXIF만 읽는다). 패키지가 이 경로의 타입을 따로 두지 않아 전체 묶음의 타입을 쓴다.
declare module "exifr/dist/lite.esm.mjs" {
  import exifr from "exifr"
  export default exifr
}
