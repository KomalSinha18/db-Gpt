"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Database,
  Wand2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Download,
} from "lucide-react";

interface QueryResult {
  result: Record<string, unknown>[];
  rowCount: number;
  executedAt: string;
  currentPage?: number;
  totalPages?: number;
}

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(50); // Fixed page size
  const [generatedSQL, setGeneratedSQL] = useState<string>(""); // Store the generated SQL

  // Helper function to add pagination to SQL
  const addPaginationToSQL = (sql: string, page: number): string => {
    // Check if query already has LIMIT clause
    const hasLimit = /LIMIT\s+\d+/i.test(sql);

    if (hasLimit) {
      // If query already has LIMIT, don't add pagination LIMIT
      console.log("Query already has LIMIT, skipping pagination");
      return sql;
    } else {
      // Add pagination LIMIT/OFFSET
      const paginatedSql = `${sql} LIMIT ${pageSize} OFFSET ${
        (page - 1) * pageSize
      }`;
      console.log("Added pagination LIMIT/OFFSET");
      return paginatedSql;
    }
  };

  const handleQuery = async (page: number = 1) => {
    if (!prompt.trim()) {
      setError("Please enter a question");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      // First generate SQL
      const askResponse = await fetch("/api/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt, database: "mylear_staging" }),
      });

      const askData = await askResponse.json();

      if (!askResponse.ok) {
        throw new Error(askData.error || "Failed to generate SQL");
      }

      // Store the generated SQL for pagination reuse
      const cleanSql = askData.sql.trim().replace(/;+$/, "");
      setGeneratedSQL(cleanSql);

      // Then run the query with pagination
      const paginatedSql = addPaginationToSQL(cleanSql, page);

      const runResponse = await fetch("/api/run-query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sql: paginatedSql }),
      });

      const runData = await runResponse.json();

      if (!runResponse.ok) {
        throw new Error(runData.error || "Failed to execute query");
      }

      setQueryResult({
        ...runData,
        currentPage: page,
        totalPages: Math.ceil(runData.rowCount / pageSize),
      });
      setCurrentPage(page);
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Failed to process query";

      // If it's a data quality issue, column error, or table error, try with the safer API
      if (
        errorMessage.includes("Invalid date data") ||
        errorMessage.includes("Value out of range") ||
        errorMessage.includes("columns that don't exist") ||
        errorMessage.includes("Unknown column") ||
        errorMessage.includes("tables that don't exist") ||
        errorMessage.includes("doesn't exist")
      ) {
        try {
          console.log("Retrying with safer SQL generation...");
          const safeAskResponse = await fetch("/api/ask-safe", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ prompt, database: "mylear_staging" }),
          });

          const safeAskData = await safeAskResponse.json();

          if (safeAskResponse.ok) {
            // Retry the query with the safer SQL
            const cleanSql = safeAskData.sql.trim().replace(/;+$/, "");
            setGeneratedSQL(cleanSql); // Store the safer SQL too
            const paginatedSql = addPaginationToSQL(cleanSql, page);

            const runResponse = await fetch("/api/run-query", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ sql: paginatedSql }),
            });

            const runData = await runResponse.json();

            if (runResponse.ok) {
              setQueryResult({
                ...runData,
                currentPage: page,
                totalPages: Math.ceil(runData.rowCount / pageSize),
              });
              setCurrentPage(page);
              setError(""); // Clear any previous errors
              return; // Success, exit the function
            }
          }
        } catch (retryError) {
          console.error("Retry with safer API also failed:", retryError);
        }
      }

      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePageChange = async (newPage: number) => {
    if (
      newPage >= 1 &&
      newPage <= (queryResult?.totalPages || 1) &&
      generatedSQL
    ) {
      setIsLoading(true);
      setError("");

      try {
        // Use the stored SQL and just change pagination
        const paginatedSql = addPaginationToSQL(generatedSQL, newPage);

        const runResponse = await fetch("/api/run-query", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ sql: paginatedSql }),
        });

        const runData = await runResponse.json();

        if (runResponse.ok) {
          setQueryResult({
            ...runData,
            currentPage: newPage,
            totalPages: Math.ceil(runData.rowCount / pageSize),
          });
          setCurrentPage(newPage);
        } else {
          throw new Error(runData.error || "Failed to execute query");
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load page");
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
      });

      // Redirect to login page - cookie is cleared automatically by the server
      window.location.href = "/login";
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const handleExportCSV = () => {
    if (!queryResult || !queryResult.result.length) return;

    const headers = getTableHeaders();
    const csvContent = [
      // CSV Header
      headers.join(","),
      // CSV Data rows
      ...queryResult.result.map((row) =>
        headers
          .map((header) => {
            const value = row[header];
            // Escape quotes and wrap in quotes if contains comma, quote, or newline
            const stringValue =
              value !== null && value !== undefined ? String(value) : "";
            return /[",\n]/.test(stringValue)
              ? `"${stringValue.replace(/"/g, '""')}"`
              : stringValue;
          })
          .join(",")
      ),
    ].join("\n");

    // Create and download file
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `query-${new Date().toISOString().split("T")[0]}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getTableHeaders = () => {
    if (!queryResult?.result || queryResult.result.length === 0) return [];
    return Object.keys(queryResult.result[0]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0a1120] text-gray-100 transition-all">
      <div className="container mx-auto px-6 py-10">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="text-center mb-12 relative"
        >
          <Button
            onClick={handleLogout}
            variant="outline"
            size="sm"
            className="absolute top-0 right-0 border-gray-700 text-gray-300 hover:bg-blue-900/30 hover:text-blue-300 rounded-full transition"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Logout
          </Button>

          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.8 }}
            className="flex flex-col items-center space-y-4"
          >
            <div className="flex items-center justify-center gap-3">
              <Database className="w-10 h-10 text-sky-400 drop-shadow-lg" />
              <h1 className="text-5xl font-extrabold bg-gradient-to-r from-sky-400 to-blue-500 bg-clip-text text-transparent drop-shadow-lg">
               Nova<span className="text-white">DB</span>
              </h1>
            </div>
            <p className="text-gray-400 text-lg max-w-md">
              Chat intelligently with your database.
            </p>
          </motion.div>
        </motion.div>

        {/* Input Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.1 }}
          className="mb-8 max-w-3xl mx-auto"
        >
          <Card className="bg-[#1e293b]/60 backdrop-blur-md border border-blue-900/40 shadow-[0_0_25px_-10px_rgba(56,189,248,0.5)] rounded-2xl transition-all hover:shadow-[0_0_35px_-5px_rgba(56,189,248,0.6)]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sky-400">
                <Wand2 className="w-5 h-5" />
                Ask a Question
              </CardTitle>
              <CardDescription className="text-gray-400">
                Discover insights from your data — powered by AI and simplicity
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 py-6">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., Show all courses, List students enrolled, Count total enrollments..."
                className="min-h-[120px] bg-[#0f172a]/70 border border-gray-700 text-gray-200 focus:ring-2 focus:ring-sky-400 rounded-xl"
              />
              <Button
                onClick={() => handleQuery(1)}
                disabled={isLoading}
                className="w-full bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-semibold rounded-xl py-2 transition-all duration-300"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4 mr-2" />
                    Generate & Run Query
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        {/* Error Display */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 max-w-3xl mx-auto"
          >
            <Card className="border-red-400/30 bg-red-900/30 backdrop-blur-md rounded-xl shadow-md">
              <CardContent className="pt-6">
                <p className="text-red-400 text-center font-medium">{error}</p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Results Section */}
        {queryResult && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="max-w-7xl mx-auto"
          >
            <Card className="bg-[#1e293b]/60 backdrop-blur-md border border-blue-900/40 shadow-[0_0_25px_-10px_rgba(56,189,248,0.5)] rounded-2xl overflow-hidden">
              <CardHeader className="flex justify-between items-center border-b border-gray-800">
                <div>
                  <CardTitle className="text-gray-100">Query Results</CardTitle>
                  <CardDescription className="text-gray-400">
                    {queryResult.rowCount} rows returned • Page{" "}
                    {queryResult.currentPage} of {queryResult.totalPages}
                  </CardDescription>
                </div>
                <Button
                  onClick={handleExportCSV}
                  variant="outline"
                  size="sm"
                  className="flex items-center gap-2 border-gray-700 text-sky-400 hover:bg-sky-900/30 rounded-lg transition"
                >
                  <Download className="w-4 h-4" />
                  Export CSV
                </Button>
              </CardHeader>

              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table className="">
                    <TableHeader className="bg-blue-900/30">
                      <TableRow>
                        {getTableHeaders().map((header) => (
                          <TableHead
                            key={header}
                            className="text-gray-300 font-semibold uppercase tracking-wide text-sm"
                          >
                            {header}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {queryResult.result.map((row, index) => (
                        <motion.tr
                          key={index}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.03 }}
                          className="hover:bg-blue-900/20 transition-colors"
                        >
                          {getTableHeaders().map((header) => (
                            <TableCell
                              key={header}
                              className="text-gray-300 border-b border-gray-800 py-3"
                            >
                              {row[header]?.toString() || "null"}
                            </TableCell>
                          ))}
                        </motion.tr>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Pagination */}
                {queryResult.totalPages && queryResult.totalPages > 1 && (
                  <div className="flex items-center justify-between px-6 py-4 bg-[#0f172a]/60 border-t border-gray-800">
                    <div className="text-sm text-gray-400">
                      Showing page {queryResult.currentPage} of{" "}
                      {queryResult.totalPages}
                    </div>
                    <div className="flex items-center gap-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1 || isLoading}
                        className="border-gray-700 text-gray-300 hover:bg-blue-900/40"
                      >
                        <ChevronLeft className="w-4 h-4 mr-1" />
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={
                          currentPage === queryResult.totalPages || isLoading
                        }
                        className="border-gray-700 text-gray-300 hover:bg-blue-900/40"
                      >
                        Next
                        <ChevronRight className="w-4 h-4 ml-1" />
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </div>
  );
}
