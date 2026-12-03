"use client";

import React, { useState, useEffect } from 'react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useWallets } from "@/providers/wallet-provider";
import { usePortfolioData } from "@/hooks/use-portfolio-data";
import { TrendingUp, TrendingDown } from "lucide-react";

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8', '#82CA9D', '#FFC658'];

// Custom tooltip component matching LendingInterestRateChart style
const CustomTooltip = ({ active, payload, label, dataKey }: any) => {
  if (active && payload && payload.length) {
    // For portfolio value chart
    if (dataKey === 'value') {
      return (
        <div className="rounded-lg border border-gray-800 bg-black/90 p-3">
          <p className="mb-1 text-xs text-gray-400">
            Date: {label}
          </p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="text-gray-300">
                {entry.name}:
              </span>
              <span className="font-medium text-white">
                ${Number(entry.value).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2
                })}
              </span>
            </div>
          ))}
        </div>
      );
    }

    // For allocation pie chart
    if (dataKey === 'allocation') {
      return (
        <div className="rounded-lg border border-gray-800 bg-black/90 p-3">
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.payload.fill }}
              />
              <span className="text-gray-300">
                {entry.name}:
              </span>
              <span className="font-medium text-white">
                {Number(entry.value).toFixed(2)}%
              </span>
            </div>
          ))}
        </div>
      );
    }

    // For performance bar chart
    if (dataKey === 'performance') {
      return (
        <div className="rounded-lg border border-gray-800 bg-black/90 p-3">
          <p className="mb-1 text-xs text-gray-400">
            {label}
          </p>
          {payload.map((entry: any, index: number) => (
            <div key={index} className="flex items-center gap-2 text-sm">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="text-gray-300">
                {entry.name}:
              </span>
              <span className={`font-medium ${entry.value >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                {entry.value >= 0 ? '+' : ''}{Number(entry.value).toFixed(2)}%
              </span>
            </div>
          ))}
        </div>
      );
    }
  }
  return null;
};

export default function PortfolioCharts() {
  const [isClient, setIsClient] = useState(false);
  const { state } = useWallets();
  const portfolioData = usePortfolioData(state.selectedAccount?.address);

  useEffect(() => {
    setIsClient(true);
  }, []);

  if (!isClient) {
    return null; // Prevent SSR issues with Recharts
  }

  // Show loading skeleton while data is being fetched
  if (portfolioData.isLoading) {
    return (
      <Card className="col-span-12">
        <CardHeader>
          <CardTitle>Portfolio Analytics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Skeleton className="h-[400px] w-full" />
            <div className="flex gap-4">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-24" />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Show message if no wallet is connected
  if (!state.selectedAccount?.address) {
    return (
      <Card className="col-span-12">
        <CardHeader>
          <CardTitle>Portfolio Analytics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center h-[400px] text-muted-foreground">
            Connect your wallet to view portfolio analytics
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="col-span-12">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Portfolio Analytics</CardTitle>
          <div className="flex items-center gap-2 text-sm">
            {portfolioData.totalValue > 0 && (
              <>
                <span className="text-lg font-semibold">
                  ${portfolioData.totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <div className={`flex items-center gap-1 ${portfolioData.dayChange >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                  {portfolioData.dayChange >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                  <span>
                    {portfolioData.dayChange >= 0 ? '+' : ''}{portfolioData.dayChangePercent.toFixed(2)}%
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="value" className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-4">
            <TabsTrigger value="value">Portfolio Value</TabsTrigger>
            <TabsTrigger value="allocation">Asset Allocation</TabsTrigger>
            <TabsTrigger value="performance">Performance</TabsTrigger>
          </TabsList>

          <TabsContent value="value" className="h-[300px] sm:h-[400px]">
            {portfolioData.portfolioValue.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={portfolioData.portfolioValue}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22c55e" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#22c55e" stopOpacity={0.1}/>
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12 }}
                    tickMargin={8}
                  />
                  <YAxis
                    width={60}
                    tickFormatter={(value) => `$${value.toLocaleString()}`}
                    tick={{ fontSize: 12 }}
                  />
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <Tooltip content={<CustomTooltip dataKey="value" />} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="Portfolio Value"
                    stroke="#22c55e"
                    fillOpacity={1}
                    fill="url(#colorValue)"
                    strokeWidth={2}
                    activeDot={{ r: 6, stroke: '#22c55e', strokeWidth: 2, fill: '#fff' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                No portfolio data available
              </div>
            )}
          </TabsContent>

          <TabsContent value="allocation" className="h-[400px]">
            {portfolioData.assetAllocation.length > 0 ? (
              <div className="flex flex-col md:flex-row items-center justify-center h-full">
                <div className="w-full md:w-1/2 h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={portfolioData.assetAllocation}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="value"
                        label={({ name, value }: { name: string, value: number }) => `${name} ${value.toFixed(1)}%`}
                      >
                        {portfolioData.assetAllocation.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip dataKey="allocation" />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full md:w-1/2 space-y-2 px-4">
                  {portfolioData.assetAllocation.map((asset, index) => (
                    <div key={asset.name} className="flex items-center justify-between">
                      <div className="flex items-center">
                        <div
                          className="w-4 h-4 rounded-full mr-2"
                          style={{ backgroundColor: COLORS[index % COLORS.length] }}
                        />
                        <span>{asset.name}</span>
                      </div>
                      <span className="font-medium">{asset.value.toFixed(2)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                No asset allocation data available
              </div>
            )}
          </TabsContent>

          <TabsContent value="performance" className="h-[400px]">
            {portfolioData.performance.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={portfolioData.performance}>
                  <XAxis dataKey="name" />
                  <YAxis label={{ value: 'Return %', angle: -90, position: 'insideLeft' }} />
                  <Tooltip content={<CustomTooltip dataKey="performance" />} />
                  <Legend />
                  <Bar dataKey="value" name="24h Return" fill="#8884d8">
                    {portfolioData.performance.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.name === 'Your Portfolio' ? '#4f46e5' : COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                No performance data available
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
