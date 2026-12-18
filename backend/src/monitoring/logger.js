import { randomUUID } from "node:crypto";

export class Logger {
  constructor(moduleName) {
    this.moduleName = moduleName;
  }

  log(level, message, metadata = {}) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      level,
      module: this.moduleName,
      message,
      ...metadata,
    };
    const output = JSON.stringify(logEntry)
    if (level === "ERROR") {
      console.error(output);
    } else if (level === "WARN") {
      console.warn(output);
    } else {
      console.log(output);
    }
  }

  info(message, metadata = {}) {
    this.log("INFO", message, metadata);
  }

  warn(message, metadata = {}) {
    this.log("WARN", message, metadata);
  }

  error(message, metadata = {}) {
    this.log("ERROR", message, metadata);
  }
}