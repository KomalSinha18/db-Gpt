"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Database, Loader2, CheckCircle } from "lucide-react";

export default function SchemaPage() {
  const [isInitializing, setIsInitializing] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState("");

  const handleInitializeSchema = async () => {
    setIsInitializing(true);
    setError("");

    try {
      const response = await fetch("/api/init-schema", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ database: "mylear_staging" }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to initialize schema");
      }

      setIsSuccess(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initialize schema"
      );
    } finally {
      setIsInitializing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#0a1120] flex items-center justify-center text-gray-100 overflow-hidden">
      <div className="container mx-auto px-6 py-12">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
          className="text-center mb-10"
        >
          <h1 className="text-4xl font-bold mb-4 flex justify-center items-center gap-3">
            <Database className="w-10 h-10 text-sky-400 drop-shadow-lg" />
            Initialize Database Schema
          </h1>
          <p className="text-gray-400 text-lg max-w-lg mx-auto">
            Extract and store your course database schema in the vector database
            for AI-powered queries.
          </p>
        </motion.div>

        {/* Card */}
        <div className="max-w-2xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.2 }}
          >
            <Card className="bg-[#1e293b]/60 backdrop-blur-md border border-blue-900/40 shadow-[0_0_25px_-10px_rgba(56,189,248,0.5)] rounded-2xl hover:shadow-[0_0_35px_-5px_rgba(56,189,248,0.6)] transition-all">
              <CardHeader>
                <CardTitle className="text-sky-400">
                  Database Schema Setup
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Initialize the schema for your database. This will:
                  <ul className="list-disc list-inside mt-2 space-y-1">
                    <li>Extract table schemas from your course database</li>
                    <li>Generate embeddings for each table</li>
                    <li>Store embeddings in the vector database</li>
                  </ul>
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6">
                {isSuccess ? (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.8 }}
                    className="text-center py-8"
                  >
                    <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                    <h3 className="text-xl font-semibold text-green-500 mb-2">
                      Schema Initialized Successfully!
                    </h3>
                    <p className="text-gray-300">
                      Your database schema has been extracted and stored in the
                      vector database.
                    </p>
                    <Button
                      onClick={() => (window.location.href = "/")}
                      className="mt-4 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-semibold rounded-xl py-2 shadow-lg hover:shadow-[0_0_20px_#38bdf8] transition-all duration-300"
                    >
                      Go to NovaDB
                    </Button>
                  </motion.div>
                ) : (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.8 }}
                    className="text-center py-8"
                  >
                    <Database className="w-16 h-16 text-sky-400 mx-auto mb-4" />
                    <h3 className="text-xl font-semibold mb-4">
                      Ready to Initialize Schema
                    </h3>
                    <p className="text-gray-300 mb-6">
                      Click the button below to extract and store your database
                      schema.
                    </p>
                    <Button
                      onClick={handleInitializeSchema}
                      disabled={isInitializing}
                      size="lg"
                      className="bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-semibold rounded-xl py-2 shadow-lg hover:shadow-[0_0_20px_#38bdf8] transition-all duration-300"
                    >
                      {isInitializing ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Initializing Schema...
                        </>
                      ) : (
                        <>
                          <Database className="w-4 h-4 mr-2" />
                          Initialize Schema
                        </>
                      )}
                    </Button>
                  </motion.div>
                )}

                {error && (
                  <div className="p-4 bg-red-900/30 border border-red-400/30 rounded-md">
                    <p className="text-red-400">{error}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
