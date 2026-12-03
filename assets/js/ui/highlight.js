/* =====================================================================
 * ui/highlight.js — lightweight C++ / JS / Python syntax highlighter
 * ===================================================================== */
(function (root) {
  'use strict';
  const V = root.VTVL = root.VTVL || {};
  const { escapeHtml } = V;

  const KEYWORDS = new Set([
    'if', 'else', 'for', 'while', 'switch', 'case', 'default', 'break', 'continue', 'return',
    'struct', 'class', 'enum', 'namespace', 'public', 'private', 'static', 'const', 'constexpr',
    'inline', 'void', 'bool', 'true', 'false', 'nullptr', 'auto', 'using', 'typedef',
    'function', 'let', 'var', 'new', 'typeof', 'this', 'import', 'from', 'def', 'in', 'not', 'and', 'or'
  ]);
  const TYPES = new Set([
    'uint8_t', 'uint16_t', 'uint32_t', 'int8_t', 'int16_t', 'int32_t', 'size_t',
    'float', 'double', 'int', 'char', 'FlightState', 'Controller', 'Estimator',
    'Sensors', 'Actuators', 'Logger', 'Telemetry', 'ImuSample', 'SensorSnapshot',
    'ActuatorFeedback', 'GpsFix', 'ThrustRef', 'FailsafeLimits', 'FailsafeTimers',
    'ControllerConfig', 'ControllerOutputs', 'Packet', 'State', 'Config', 'ActuatorPins', 'File'
  ]);

  V.highlightCode = function (src, lang = 'cpp') {
    const tokens = [];
    const rx = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?f?\b|\b[A-Za-z_]\w*\b)/g;
    let last = 0, m;
    while ((m = rx.exec(src)) !== null) {
      if (m.index > last) tokens.push(escapeHtml(src.slice(last, m.index)));
      const tok = m[0];
      let cls = '';
      if (tok.startsWith('//') || tok.startsWith('/*')) cls = 'tok-c';
      else if (tok.startsWith('#')) cls = lang === 'python' ? 'tok-c' : 'tok-p';
      else if (tok.startsWith('"') || tok.startsWith("'")) cls = 'tok-s';
      else if (/^(0x|\d)/.test(tok)) cls = 'tok-n';
      else if (KEYWORDS.has(tok)) cls = 'tok-k';
      else if (TYPES.has(tok)) cls = 'tok-t';
      tokens.push(cls ? `<span class="${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok));
      last = rx.lastIndex;
    }
    if (last < src.length) tokens.push(escapeHtml(src.slice(last)));
    return tokens.join('');
  };
})(typeof window !== 'undefined' ? window : globalThis);
