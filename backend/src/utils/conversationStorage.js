import Conversation from "../model/conversation.model.js";
import Message from "../model/message.model.js";

let storageMigration;

export async function ensureConversationStorage() {
  if (!storageMigration) {
    storageMigration = (async () => {
      let indexes = [];
      try {
        indexes = await Conversation.collection.indexes();
      } catch (error) {
        if (error.codeName !== "NamespaceNotFound" && error.code !== 26) {
          throw error;
        }
      }
      const uniqueThreadIndex = indexes.find((index) =>
        index.unique && index.key.threadId === 1
      );

      if (uniqueThreadIndex) {
        try {
          await Conversation.collection.dropIndex(uniqueThreadIndex.name);
        } catch (error) {
          if (error.codeName !== "IndexNotFound" && error.code !== 27) {
            throw error;
          }
        }
      }

      await Conversation.collection.createIndex({ threadId: 1 }, { name: "threadId_1" });

      const existingConversations = await Conversation.find({
        messageStorageVersion: { $ne: 1 }
      })
        .select("_id userId threadId")
        .lean();

      for (const conversation of existingConversations) {
        await Message.updateMany(
          {
            userId: conversation.userId,
            threadId: conversation.threadId,
            conversationId: { $exists: false }
          },
          {
            $set: {
              conversationId: conversation._id,
              threadId: `chat-${conversation.userId}-bot`
            }
          }
        );
        await Conversation.updateOne(
          { _id: conversation._id },
          {
            $set: {
              threadId: `chat-${conversation.userId}-bot`,
              messageStorageVersion: 1
            }
          }
        );
      }
    })();
  }

  try {
    await storageMigration;
  } catch (error) {
    storageMigration = undefined;
    throw error;
  }
}
