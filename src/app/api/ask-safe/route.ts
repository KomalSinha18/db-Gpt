import { NextRequest, NextResponse } from "next/server";
import { searchRelevantSchemas } from "@/lib/schemaEmbedder";

export async function POST(request: NextRequest) {
  try {
    const { prompt, database } = await request.json();

    if (!prompt || !database) {
      return NextResponse.json(
        { error: "Prompt and database name are required" },
        { status: 400 }
      );
    }

    console.log(`Searching for relevant schemas for prompt: ${prompt}`);
    const relevantSchemas = await searchRelevantSchemas(prompt, database);

    if (relevantSchemas.length === 0) {
      return NextResponse.json(
        { error: "No relevant schema found for your prompt" },
        { status: 404 }
      );
    }

    // Generate a safer SQL query that avoids problematic date columns
    const systemPrompt = `You are an expert MySQL query generator.
Given the following database schema and user question, generate a safe and valid MySQL query that retrieves the requested information.
Only return the SQL query, without any explanation.

IMPORTANT: Always wrap string values in single quotes (e.g., 'UC267', 'John', 'Active').
IMPORTANT: Always wrap table names and column names in backticks if they contain special characters.
IMPORTANT: NEVER use SELECT * FROM tables that contain a 'dob' column as it has invalid date data.
IMPORTANT: Always explicitly list the columns you want to select, excluding any 'dob' columns.
IMPORTANT: If you need to filter by date, use 'created_at' or 'updated_at' columns instead of 'dob'.
IMPORTANT: Use simple date comparisons like DATE(created_at) = CURDATE() or YEAR(created_at) = YEAR(NOW()).
IMPORTANT: For webusers table, use columns like: id, name, email, phone, status, created_at, updated_at (but NEVER dob).
IMPORTANT: Keep column lists concise - only select the most relevant columns for the query, not all columns.
IMPORTANT: For bookings table, use key columns like: id, booking_code, store_id, amount, status, created_at, payment_status.
IMPORTANT: Be conservative with column names - only use columns that are clearly defined in the schema.
IMPORTANT: If you're unsure about a column name, avoid using it or use a more generic approach.
IMPORTANT: For store lookups, try using 'id' or 'name' columns instead of assuming 'shortcode' exists.
IMPORTANT: Be very conservative with table names - only use tables that are clearly defined in the schema.
IMPORTANT: Avoid assuming table names like 'cloth' - use the exact table names from the schema.
IMPORTANT: If you need cloth information, look for tables like 'cloths', 'cloth_types', or similar in the schema.
IMPORTANT: When in doubt about table names, use simpler queries without JOINs.
IMPORTANT: If the user asks for cloth names with pricelists, make sure to include cloths.name in the SELECT clause.
IMPORTANT: When JOINing with cloths table, always select cloths.name to show the cloth name.
IMPORTANT: If the user asks for city names with pricelists, make sure to include cities.name in the SELECT clause.
IMPORTANT: When JOINing with cities table, always select cities.name to show the city name.

Available schema:
${relevantSchemas.join("\n")}

User question: ${prompt}

Generate a safe SELECT query only. Do not include any DDL, DML, or DCL statements. Only SELECT queries are allowed.
If the user asks about user creation dates, use 'created_at' instead of 'dob' to avoid invalid date errors.`;

    // Create a custom generateSQL function for this endpoint
    const openai = (await import("openai")).default;
    const openaiClient = new openai.OpenAI({
      apiKey: process.env.OPENAI_API_KEY!,
    });

    const completion = await openaiClient.chat.completions.create({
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

    let sql = completion.choices[0]?.message?.content?.trim() || "";

    // Clean up the SQL - remove any markdown formatting or extra text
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

    // Basic validation to ensure it's a SELECT query
    if (!sql.toLowerCase().startsWith("select")) {
      console.log("Generated SQL doesn't start with SELECT:", sql);
      throw new Error("Only SELECT queries are allowed");
    }

    return NextResponse.json({ sql });
  } catch (error) {
    console.error("Error generating SQL:", error);
    return NextResponse.json(
      { error: "Failed to generate SQL query" },
      { status: 500 }
    );
  }
}
