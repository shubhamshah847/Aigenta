import InputSanitizer from "./InputSanitizer.js";
import PIIDetector from "./PIIDetector.js";
import { GuardRailsInputCheck } from "./inputGuardRails.js";
import OutputValidator from "./OutputValidator.js";

class InputSecurePipeline {
    constructor() {
        // Initialize security components
        this.sanitizer = new InputSanitizer();
        this.piiDetector = new PIIDetector();
    }

    async process(userInput) {
        const result = {
            blocked: false,
            output: null,
            securityNotes: []
        };

        // STEP 1: Check suspicious input
        const suspicious = this.sanitizer.isSuspicious(userInput);

        if (suspicious.suspicious) {
            result.blocked = true;
            result.securityNotes.push("Suspicious input detected");
            return result;
        }

        // STEP 2: Mask PII
        let sanitized = this.sanitizer.sanitize(userInput);

        const piiFound = this.piiDetector.detect(sanitized);

        if (Object.keys(piiFound).length > 0) {
            sanitized = this.piiDetector.mask(sanitized);
            result.securityNotes.push("Input PII masked");
        }

        // STEP 3: LLM security check
        const guardResult = await GuardRailsInputCheck(userInput);

        // STEP 4: Generate AI response
        // const response = await this.llm.invoke(sanitized);

        // const output = response.content;

        // // STEP 5: Validate AI response
        return {
            isSafe: true
        }
    }
}


class OutputSecurePipeline {
    constructor() {
        this.validator = new OutputValidator();
    }
    async process(output) {
        const result = {
            output: null,
            securityNotes: []
        };
        const validation = this.validator.validate(output);
        console.log("Output validation result:", validation);

        if (!validation.valid) {
            result.securityNotes.push(validation.reason);
        }
        result.output = validation.cleanedOutput;
        return result;
    }
}

export { InputSecurePipeline, OutputSecurePipeline };
