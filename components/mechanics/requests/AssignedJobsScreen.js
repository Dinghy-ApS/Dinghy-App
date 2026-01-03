// /components/mechanics/requests/AssignedJobsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, FlatList, ActivityIndicator, TouchableOpacity, Alert } from "react-native";

import styles from "../../../styles/mechanics/requests/assignedJobsStyles";
import JobCard from "./JobCard";

import {
  DKK,
  getCurrentUserId,
  getServiceCatalogMap,
  listAssignedJobs,
  normalizeServiceRequest,
  openMapsRoute,
} from "../../../services/requestsService";

export default function AssignedJobsScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [catalogMap, setCatalogMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [jobs, setJobs] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const id = await getCurrentUserId();
      setUid(id);

      const map = await getServiceCatalogMap();
      setCatalogMap(map || {});

      const rows = await listAssignedJobs(id);
      setJobs(rows);
    } catch (e) {
      console.error("AssignedJobs load error:", e);
      Alert.alert("Fejl", e?.message || "Kunne ikke hente opgaver.");
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const items = useMemo(() => {
    return (jobs || [])
      .map((sr) => normalizeServiceRequest(sr, catalogMap))
      .map((j) => {
        const price = Number.isFinite(Number(j.accepted_price))
          ? DKK(j.accepted_price)
          : Number.isFinite(Number(j.budget))
          ? DKK(j.budget)
          : "—";

        const status = String(j.status || "").replaceAll("_", " ");

        return {
          ...j,
          priceLabel: price,
          desc: j.description || "",
          meta: status ? `Status: ${status}` : "",
        };
      });
  }, [jobs, catalogMap]);

  const openDetails = (jobId) => navigation.navigate("JobDetail", { jobId, viewAs: "provider" });

  const openChat = (job) =>
    navigation.navigate("Chat", {
      jobId: job.id,
      ownerId: job.owner_id,
      providerId: uid,
      otherName: "Bådejer",
    });

  const openRoute = async (job) => {
    if (!job?.locationParsed) return;
    const ok = await openMapsRoute(job.locationParsed);
    if (!ok) Alert.alert("Kunne ikke åbne Maps", "Prøv igen.");
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter mine opgaver…</Text>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.emptyTitle}>Ingen opgaver</Text>
        <Text style={styles.emptySubtitle}>
          Når du bliver tildelt en opgave, vises den her indtil den er afsluttet.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={items}
        keyExtractor={(it) => String(it.id)}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <JobCard
            styles={styles}
            job={item}
            onPress={() => openDetails(item.id)}
            footer={
              <View style={styles.rowButtons}>
                <TouchableOpacity style={styles.btnDark} onPress={() => openDetails(item.id)}>
                  <Text style={styles.btnDarkText}>Detaljer</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.btnPrimary} onPress={() => openChat(item)}>
                  <Text style={styles.btnPrimaryText}>Åbn chat</Text>
                </TouchableOpacity>

                {!!item.locationParsed && (
                  <TouchableOpacity style={styles.btnPrimary} onPress={() => openRoute(item)}>
                    <Text style={styles.btnPrimaryText}>Åbn rute</Text>
                  </TouchableOpacity>
                )}
              </View>
            }
          />
        )}
      />
    </View>
  );
}
