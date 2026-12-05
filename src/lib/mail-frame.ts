/** Blocks scripts and anything loaded from elsewhere, so opening a mail tells its sender nothing. Prepend to mail HTML shown in a sandboxed iframe. */
export const MAIL_FRAME_POLICY =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:\">";
