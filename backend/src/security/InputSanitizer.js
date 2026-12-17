class InputSanitizer {
    constructor() {
        this.patterns = [
            /ignore\s+(all\s+)?previous\s+instructions/i,
            /forget\s+(all\s+)?previous/i,
            /bypass\s+(all\s+)?restrictions/i
        ];
    }

    isSuspicious(text) {
        for (const pattern of this.patterns) {
            if (pattern.test(text)) {
                return {
                    suspicious: true,
                    reason: "Suspicious pattern detected"
                };
            }
        }

        return {
            suspicious: false,
            reason: null
        };
    }

    sanitize(text) {
        text = text.replace(/[-]{3,}/g, "");
        text = text.replace(/[=]{3,}/g, "");

        text = text.replace(/{{/g, "{ {")
            .replace(/}}/g, "} }");

        return text.trim();
    }
}


export default InputSanitizer;