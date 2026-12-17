
class PIIDetector {
  constructor() {
    this.patterns = {
      email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,

      phone: /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g,

      ssn: /\b\d{3}-\d{2}-\d{4}\b/g,

      creditCard: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/g,

      ipAddress: /\b\d{1,3}(?:\.\d{1,3}){3}\b/g
    };
  }

  // Detect PII
  detect(text) {
    const found = {};

    for (const [type, pattern] of Object.entries(this.patterns)) {
      const matches = text.match(pattern);

      if (matches) {
        found[type] = matches;
      }
    }

    return found;
  }

  // Mask PII
  mask(text) {
    let masked = text;

    const replacements = {
      email: "[EMAIL REDACTED]",
      phone: "[PHONE REDACTED]",
      ssn: "[SSN REDACTED]",
      creditCard: "[CARD REDACTED]",
      ipAddress: "[IP REDACTED]"
    };

    for (const [type, pattern] of Object.entries(this.patterns)) {
      masked = masked.replace(pattern, replacements[type]);
    }

    return masked;
  }
}

export default PIIDetector;
