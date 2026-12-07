import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppProvider } from "./state";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import { BusinessDetail, BusinessList } from "./pages/Businesses";
import Move from "./pages/Move";
import Payout from "./pages/Payout";
import Streams from "./pages/Streams";
import Reserves from "./pages/Reserves";
import Approvals from "./pages/Approvals";
import Activity from "./pages/Activity";
import Team from "./pages/Team";
import Cash from "./pages/Cash";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import "./style.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="businesses" element={<BusinessList />} />
            <Route path="businesses/:id" element={<BusinessDetail />} />
            <Route path="move" element={<Move />} />
            <Route path="payout" element={<Payout />} />
            <Route path="streams" element={<Streams />} />
            <Route path="reserves" element={<Reserves />} />
            <Route path="approvals" element={<Approvals />} />
            <Route path="activity" element={<Activity />} />
            <Route path="team" element={<Team />} />
            <Route path="cash" element={<Cash />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
