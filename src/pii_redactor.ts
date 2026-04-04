
export class PIIRedactor {
  private static instance: PIIRedactor;
  
  // Patterns for PII
  private patterns = {
    email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    phone: /(\+?\d{1,3}[-.\s]?)?(\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4,6}/g,
    // Address (Simple German format: Street + No, Zip + City)
    address: /\b[A-ZÄÖÜ][a-zäöüß]+(?:\s[A-ZÄÖÜ][a-zäöüß]+)*\s\d+[a-z]?\b,\s\d{5}\s[A-ZÄÖÜ][a-zäöüß]+\b/g
  };

  private constructor() {}

  public static getInstance(): PIIRedactor {
    if (!PIIRedactor.instance) {
      PIIRedactor.instance = new PIIRedactor();
    }
    return PIIRedactor.instance;
  }

  public redact(text: string): string {
    let redacted = text;
    
    redacted = redacted.replace(this.patterns.email, "[E-MAIL REDACTED]");
    redacted = redacted.replace(this.patterns.phone, "[PHONE REDACTED]");
    // redacted = redacted.replace(this.patterns.address, "[ADDRESS REDACTED]"); // Addresses can be false positive heavy, disable for now or refine.

    return redacted;
  }

  /** Redact sensitive data from a whole conversation history */
  public redactMessages(messages: any[]): any[] {
    return messages.map(msg => {
      if (typeof msg.content === "string") {
        return { ...msg, content: this.redact(msg.content) };
      } else if (Array.isArray(msg.content)) {
        return {
          ...msg,
          content: msg.content.map((block: any) => {
            if (block.type === "text") {
              return { ...block, text: this.redact(block.text) };
            }
            return block;
          })
        };
      }
      return msg;
    });
  }
}
