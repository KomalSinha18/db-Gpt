import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const { sql } = await request.json();

    if (!sql) {
      return NextResponse.json(
        { error: "SQL query is required" },
        { status: 400 }
      );
    }

    // Basic security validation - only allow SELECT statements
    const trimmedSql = sql.trim().toLowerCase();
    if (!trimmedSql.startsWith("select")) {
      return NextResponse.json(
        { error: "Only SELECT queries are allowed for security reasons" },
        { status: 400 }
      );
    }

    // Check for potentially dangerous SQL patterns
    const dangerousPatterns = [
      "drop ",
      "delete ",
      "insert ",
      "update ",
      "create ",
      "alter ",
      "truncate ",
      "exec ",
      "execute ",
      "sp_",
      "xp_",
      "--",
      "/*",
      "*/",
      // Removed semicolon from dangerous patterns as it's commonly used in SELECT queries
    ];

    const matchedPatterns = dangerousPatterns.filter((pattern) => {
      // Escape special regex characters and use word boundaries for more precise matching
      const escapedPattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b${escapedPattern}\\b`, "i");
      return regex.test(trimmedSql);
    });

    if (matchedPatterns.length > 0) {
      console.log(`Dangerous patterns found: ${matchedPatterns.join(", ")}`);
      return NextResponse.json(
        {
          error:
            "Query contains potentially dangerous patterns. Only simple SELECT queries are allowed.",
          matchedPatterns: matchedPatterns,
        },
        { status: 400 }
      );
    }

    console.log(`Executing SQL query: ${sql}`);

    // Execute the query with timeout and better error handling
    let result: unknown[];
    try {
      result = (await Promise.race([
        db.$queryRawUnsafe(sql),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error("Query timeout after 30 seconds")),
            30000
          )
        ),
      ])) as unknown[];
    } catch (queryError) {
      console.error("Database query error:", queryError);

      // Handle specific database errors
      if (queryError instanceof Error) {
        if (queryError.message.includes("Value out of range error")) {
          throw new Error(
            "Invalid date data found in the database. Please contact administrator to fix data quality issues."
          );
        } else if (queryError.message.includes("Unknown column")) {
          throw new Error(
            "The query references columns that don't exist in the database."
          );
        } else if (
          queryError.message.includes("Table") &&
          queryError.message.includes("doesn't exist")
        ) {
          throw new Error(
            "The query references tables that don't exist in the database."
          );
        } else if (queryError.message.includes("syntax")) {
          throw new Error("SQL syntax error in the generated query.");
        } else {
          throw new Error(`Database error: ${queryError.message}`);
        }
      }
      throw new Error("An unexpected database error occurred.");
    }

    // Get total count for pagination (remove LIMIT/OFFSET from SQL)
    let totalCount = Array.isArray(result) ? result.length : 1;
    if (trimmedSql.includes("limit") && trimmedSql.includes("offset")) {
      try {
        // Remove LIMIT/OFFSET and any trailing semicolons
        const countSql = sql
          .replace(/\s+LIMIT\s+\d+\s+OFFSET\s+\d+/i, "")
          .replace(/;+$/, "");
        const countResult = await db.$queryRawUnsafe(
          `SELECT COUNT(*) as total FROM (${countSql}) as count_query`
        );
        totalCount =
          Array.isArray(countResult) && countResult.length > 0
            ? Number((countResult[0] as { total: number }).total)
            : 0;
      } catch (countError) {
        console.warn("Failed to get total count:", countError);
      }
    }

    // Convert BigInt values to strings for JSON serialization
    const serializableResult = JSON.parse(
      JSON.stringify(result, (key, value) =>
        typeof value === "bigint" ? value.toString() : value
      )
    );

    return NextResponse.json({
      result: serializableResult,
      rowCount: totalCount, // Total count for pagination
      currentPageCount: Array.isArray(result) ? result.length : 1, // Current page count
      executedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Error executing SQL query:", error);

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
