import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

// Post-process SQL to fix common issues
function postProcessSQL(sql: string): string {
  console.log("Original SQL:", sql);

  // Fix malformed quoted functions (e.g., 'YEA'R( -> YEAR()
  sql = sql.replace(/'([A-Z]{2,4})'([A-Z])\(/gi, "$1$2(");
  console.log("After fixing malformed functions:", sql);

  // Remove duplicate LIMIT clauses - more comprehensive pattern
  sql = sql.replace(/LIMIT\s+\d+\s+LIMIT\s+\d+\s+OFFSET\s+\d+/gi, (match) => {
    console.log("Found duplicate LIMIT pattern:", match);
    const offsetMatch = match.match(/OFFSET\s+(\d+)/i);
    const limitMatches = match.match(/LIMIT\s+(\d+)/gi);
    console.log("Offset match:", offsetMatch);
    console.log("Limit matches:", limitMatches);
    if (limitMatches && offsetMatch && limitMatches.length >= 2) {
      // Use the last LIMIT value
      const lastLimit = limitMatches[limitMatches.length - 1].match(/(\d+)/);
      if (lastLimit) {
        const result = `LIMIT ${lastLimit[1]} OFFSET ${offsetMatch[1]}`;
        console.log("Replacing with:", result);
        return result;
      }
    }
    return match;
  });
  console.log("After fixing duplicate LIMIT:", sql);

  // Skip string literal fixing for now since AI is generating correct SQL
  // This was causing issues with function calls like YEAR(CURRENT_DATE)
  console.log("Skipping string literal fixing to preserve function calls");


  console.log("Final processed SQL:", sql);
  return sql;
}

export const generateEmbedding = async (text: string): Promise<number[]> => {
  try {
    const response = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
      dimensions: 1024, // Match your Pinecone index dimension
    });

    const embedding = response.data[0].embedding;
    return embedding;
  } catch (error) {
    console.error("Error generating embedding:", error);
    throw new Error("Failed to generate embedding");
  }
};

export const generateSQL = async (
  prompt: string,
  schemaContext: string[]
): Promise<string> => {
  try {
    const systemPrompt = `You are an expert MySQL query generator.
Given the following database schema and user question, generate a safe and valid MySQL query that retrieves the requested information.
Only return the SQL query, without any explanation.

        Available schema:
        ${schemaContext.join("\n")}

        User question: ${prompt}

        Generate a safe SELECT query only. Do not include any DDL, DML, or DCL statements. Only SELECT queries are allowed.
        If the query involves date filtering, be careful with date columns that might contain invalid data.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "system",
          content: systemPrompt,
        },
      ],
      max_tokens: 500,
      temperature: 0.1,
    });

    const rawSql = completion.choices[0]?.message?.content?.trim() || "";

    // Clean up the SQL - remove any markdown formatting or extra text
    let sql = rawSql;

    // Remove markdown code blocks if present
    if (sql.startsWith("```sql")) {
      sql = sql.replace(/^```sql\s*/, "").replace(/\s*```$/, "");
    } else if (sql.startsWith("```")) {
      sql = sql.replace(/^```\s*/, "").replace(/\s*```$/, "");
    }

    // Find the first SELECT statement if there's extra text
    const selectMatch = sql.match(/SELECT[\s\S]*?(?=\n\n|\n$|$)/i);
    if (selectMatch) {
      sql = selectMatch[0].trim();
    }

    sql = sql.trim();

    // Post-process SQL to fix common issues
    sql = postProcessSQL(sql);

    // Basic validation to ensure it's a SELECT query
    if (!sql.toLowerCase().startsWith("select")) {
      console.log("Generated SQL doesn't start with SELECT:", sql);
      throw new Error("Only SELECT queries are allowed");
    }

    return sql;
  } catch (error) {
    console.error("Error generating SQL:", error);
    throw new Error("Failed to generate SQL query");
  }
};

export const explainSQL = async (sql: string): Promise<string> => {
  try {
    const prompt = `Explain this SQL query in natural language, focusing on what data it retrieves and how it works:

${sql}

Provide a clear, concise explanation that a non-technical person could understand.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
      max_tokens: 200,
      temperature: 0.3,
    });

    const explanation = completion.choices[0]?.message?.content?.trim() || "";
    return explanation;
  } catch (error) {
    console.error("Error explaining SQL:", error);
    throw new Error("Failed to explain SQL query");
  }
};
