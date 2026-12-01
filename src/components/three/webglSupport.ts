let cachedSupport: 'unknown' | 'hardware' | 'fallback' = 'unknown';

export function detectHardwareWebGL(): boolean {
  if (cachedSupport === 'hardware') return true;
  if (cachedSupport === 'fallback') return false;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', {
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: true,
      }) ||
      canvas.getContext('webgl', {
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: true,
      });

    if (!gl || gl.isContextLost()) {
      cachedSupport = 'fallback';
      return false;
    }

    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');

    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName)) {
      cachedSupport = 'fallback';
      return false;
    }

    cachedSupport = 'hardware';
    return true;
  } catch {
    cachedSupport = 'fallback';
    return false;
  }
}

export function markWebGLFallback(): void {
  cachedSupport = 'fallback';
}
