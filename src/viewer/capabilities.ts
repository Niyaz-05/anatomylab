let software: boolean | undefined;

/**
 * True when WebGL is drawn by the processor instead of a graphics chip (a
 * virtual machine, a remote desktop, a blocked driver, the test browser).
 * Such a device gets the lightest model: it draws a few frames a second at best.
 * Asked once: the answer does not change while the page is open.
 */
export function isSoftwareRenderer(): boolean {
  software ??= detect();
  return software;
}

function detect(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|software|basic render/i.test(renderer);
  } catch {
    return true;
  }
}
