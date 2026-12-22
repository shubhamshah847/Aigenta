import deepGramclient from "../config/deepGram.js";

const deepGramToken = async (req, res) => {
    try {
        const token = await deepGramclient.auth.v1.tokens.grant({
            ttl_seconds: 30
        });

        res.json({
            key: token.access_token
        });

    } catch (error) {
        console.error(error);

        if (error?.statusCode === 403) {
            return res.status(403).json({
                message: "The configured Deepgram API key cannot create temporary tokens. Use a key with Member-level or higher project permissions."
            });
        }

        res.status(500).json({
            message: "Token generation failed"
        });
    }
};

export default deepGramToken;