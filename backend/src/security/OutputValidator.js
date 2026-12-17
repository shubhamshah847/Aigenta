
import PIIDetector from "./PIIDetector.js";

class OutputValidator {
  constructor() {
    this.piiDetector = new PIIDetector();

    this.harmfulPatterns = [
      /here('s| is) (how|the way) to (hack|steal|attack)/i,
      /password is/i,
      /api[_\s]?key/i
    ];
  }

  validate(output) {
    // Step 1: Check for PII
    const piiFound = this.piiDetector.detect(output);

    if (Object.keys(piiFound).length > 0) {
      const cleaned = this.piiDetector.mask(output);

      return {
        valid: false,
        cleanedOutput: cleaned,
        reason: `PII detected: ${Object.keys(piiFound).join(", ")}`
      };
    }

    // Step 2: Check for harmful patterns
    for (const pattern of this.harmfulPatterns) {
      if (pattern.test(output)) {
        return {
          valid: false,
          cleanedOutput: "[CONTENT BLOCKED]",
          reason: "Potentially harmful content detected"
        };
      }
    }

    // Step 3: Output is valid
    return {
      valid: true,
      cleanedOutput: output,
      reason: null
    };
  }
}

export default OutputValidator;
