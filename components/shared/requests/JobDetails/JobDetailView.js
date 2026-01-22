// components/shared/requests/JobDetails/JobDetailView.js
import React from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
  StatusBar,
} from "react-native";
import MapView, { Marker } from "react-native-maps";
import { Ionicons } from "@expo/vector-icons";

import RequestMediaCarousel from "../RequestMediaCarousel";
import styles from "../../../../styles/shared/requests/jobDetailStyles";

function StatusPill({ status }) {
  const s = String(status || "").toLowerCase();
  let label = s.replaceAll("_", " ");
  let pillStyle = styles.pillDefault;
  let textStyle = styles.pillDefaultText;
  let dotStyle = styles.pillDotDefault;

  if (s === "open") {
    label = "Åben";
    pillStyle = styles.pillOpen;
    textStyle = styles.pillOpenText;
    dotStyle = styles.pillDotOpen;
  } else if (s === "assigned" || s === "accepted" || s === "booked") {
    label = "Tildelt";
    pillStyle = styles.pillAssigned;
    textStyle = styles.pillAssignedText;
    dotStyle = styles.pillDotAssigned;
  } else if (s === "in_progress") {
    label = "I gang";
    pillStyle = styles.pillInProgress;
    textStyle = styles.pillInProgressText;
    dotStyle = styles.pillDotInProgress;
  } else if (s === "completed") {
    label = "Afsluttet";
    pillStyle = styles.pillCompleted;
    textStyle = styles.pillCompletedText;
    dotStyle = styles.pillDotCompleted;
  }

  return (
    <View style={[styles.pill, pillStyle]}>
      <View style={[styles.pillDot, dotStyle]} />
      <Text style={[styles.pillText, textStyle]}>{label}</Text>
    </View>
  );
}

export default function JobDetailView({
  loading,
  job,
  boat,

  title,
  createdLabel,
  locationLabel,
  priceLabel,

  P,
  saving,

  price,
  message,
  descExpanded,

  scrollRef,
  priceRef,

  setPrice,
  setMessage,
  toggleDesc,

  onBack,
  onOpenMedia,
  openRoute,
  openChat,
  onCancelProvider,

  onOpenBids,
  onDeleteRequest,

  onPrimaryPress,
  primaryCta,
  myBid,
  deadlineLabel,
}) {
  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter job…</Text>
      </View>
    );
  }

  if (!job) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundTitle}>Ikke fundet</Text>
        <Text style={styles.notFoundText}>Prøv at gå tilbage.</Text>
        <TouchableOpacity onPress={onBack} style={[styles.ctaBtn, styles.mt14]}>
          <Text style={styles.ctaBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar translucent barStyle="dark-content" backgroundColor="transparent" />

      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* COVER */}
        <View style={styles.coverWrap}>
          <RequestMediaCarousel
            media={job?.media}
            imageStyle={styles.coverImage}
            placeholderStyle={styles.coverPlaceholder}
            hideWhenEmpty={false}
            placeholderText="HarborHub"
            onPressMedia={onOpenMedia}
          />

          {/* Top actions */}
          <View style={styles.topActions}>
            <TouchableOpacity onPress={onBack} style={styles.circleBtn} activeOpacity={0.9}>
              <Ionicons name="arrow-back" size={18} color={styles._iconText.color} />
            </TouchableOpacity>

            <View style={styles.topRightActions}>
              <TouchableOpacity
                onPress={() => Alert.alert("Del", "Del-knap kan kobles på senere.")}
                style={styles.circleBtn}
                activeOpacity={0.9}
              >
                <Ionicons name="share-outline" size={18} color={styles._iconText.color} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => Alert.alert("Favorit", "Favorit kan kobles på senere.")}
                style={styles.circleBtn}
                activeOpacity={0.9}
              >
                <Ionicons name="heart-outline" size={18} color={styles._iconText.color} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* SHEET */}
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View style={styles.sheetHeaderLeft}>
              <Text style={styles.title} numberOfLines={2}>
                {title}
              </Text>

              {!!createdLabel && <Text style={styles.created}>Oprettet: {createdLabel}</Text>}

              {!!locationLabel && (
                <Text style={styles.subtle} numberOfLines={2}>
                  {locationLabel}
                </Text>
              )}
            </View>

            <StatusPill status={job.status} />
          </View>

          {/* Facts */}
          <View style={styles.factsRow}>
            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="cash-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Budget</Text>
              <Text style={styles.factValue}>{priceLabel}</Text>
            </View>

            <View style={styles.factDivider} />

            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="calendar-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Deadline</Text>
              <Text style={styles.factValue}>{deadlineLabel || "—"}</Text>
            </View>

            <View style={styles.factDivider} />

            <View style={styles.fact}>
              <View style={styles.factIconWrap}>
                <Ionicons name="construct-outline" size={18} color={styles._iconPrimary.color} />
              </View>
              <Text style={styles.factLabel}>Type</Text>
              <Text style={styles.factValue} numberOfLines={1}>
                {job.service_name || "—"}
              </Text>
            </View>
          </View>

          <View style={styles.divider} />

          {!!job.description && (
            <View style={styles.section}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="document-text-outline" size={18} color={styles._iconMuted.color} />
                <Text style={styles.sectionTitle}>Beskrivelse</Text>
              </View>

              <Text style={styles.sectionText} numberOfLines={descExpanded ? 0 : 4}>
                {job.description}
              </Text>

              <TouchableOpacity onPress={toggleDesc} activeOpacity={0.85} style={styles.linkBtn}>
                <Text style={styles.linkBtnText}>{descExpanded ? "Vis mindre" : "Vis mere"}</Text>
              </TouchableOpacity>
            </View>
          )}

          {!!boat && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="boat-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Båd</Text>
                </View>

                <Text style={styles.sectionText}>
                  {boat.name || "Båd"}
                  {!!boat.model ? ` • ${boat.model}` : ""}
                  {!!boat.year ? ` • ${boat.year}` : ""}
                </Text>

                <Text style={styles.sectionText}>
                  {!!boat.length ? `Længde: ${boat.length}m  ` : ""}
                  {!!boat.width ? `Bredde: ${boat.width}m  ` : ""}
                  {!!boat.draft ? `Dybgang: ${boat.draft}m` : ""}
                </Text>
              </View>
            </>
          )}

          {!!job.locationParsed && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="location-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Her skal du være</Text>
                </View>

                {!!job.locationParsed.label && (
                  <Text style={styles.sectionText}>{job.locationParsed.label}</Text>
                )}

                <View style={styles.mapCard}>
                  <MapView
                    pointerEvents="none"
                    style={styles.map}
                    initialRegion={{
                      latitude: job.locationParsed.lat,
                      longitude: job.locationParsed.lng,
                      latitudeDelta: 0.02,
                      longitudeDelta: 0.02,
                    }}
                  >
                    <Marker
                      coordinate={{
                        latitude: job.locationParsed.lat,
                        longitude: job.locationParsed.lng,
                      }}
                    />
                  </MapView>

                  <TouchableOpacity onPress={openRoute} style={styles.mapCta} activeOpacity={0.9}>
                    <Ionicons name="navigate-outline" size={16} color={styles._iconText.color} />
                    <Text style={styles.mapCtaText}>Åbn rute</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.tinyNote}>Lokation vises som preview. Åbn rute for navigation.</Text>
              </View>
            </>
          )}

          {/* Bid inputs (provider) */}
          {P.canBid && (
            <>
              <View style={styles.divider} />
              <View style={styles.section}>
                <View style={styles.sectionTitleRow}>
                  <Ionicons name="pricetag-outline" size={18} color={styles._iconMuted.color} />
                  <Text style={styles.sectionTitle}>Afgiv dit bud</Text>
                </View>

                {!!myBid && (
                  <Text style={styles.myBidText}>
                    Dit seneste bud: <Text style={styles.myBidStrong}>{myBid}</Text>
                  </Text>
                )}

                <TextInput
                  ref={priceRef}
                  style={styles.input}
                  placeholder="Pris (DKK)"
                  keyboardType="numeric"
                  value={price}
                  onChangeText={setPrice}
                  editable={!saving}
                  returnKeyType="next"
                />

                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  placeholder="Besked til ejeren (valgfrit)"
                  multiline
                  value={message}
                  onChangeText={setMessage}
                  editable={!saving}
                />
              </View>
            </>
          )}

          {/* Secondary actions */}
          {(P.canOpenChat || P.canCancelAsProvider || P.canViewBids || P.canDeleteRequest) && (
            <>
              <View style={styles.divider} />
              <View style={styles.sectionActions}>
                {P.canViewBids && (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={onOpenBids}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <View style={styles.btnRow}>
                      <Ionicons name="pricetags-outline" size={18} color={styles._iconText.color} />
                      <Text style={styles.secondaryBtnText}>Se bud</Text>
                    </View>
                  </TouchableOpacity>
                )}

                {P.canOpenChat && (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={openChat}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <View style={styles.btnRow}>
                      <Ionicons
                        name="chatbubble-ellipses-outline"
                        size={18}
                        color={styles._iconText.color}
                      />
                      <Text style={styles.secondaryBtnText}>Åbn chat</Text>
                    </View>
                  </TouchableOpacity>
                )}

                {P.canCancelAsProvider && (
                  <TouchableOpacity
                    style={styles.dangerBtn}
                    onPress={onCancelProvider}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <View style={styles.btnRow}>
                      <Ionicons
                        name="close-circle-outline"
                        size={18}
                        color={styles._iconDanger.color}
                      />
                      <Text style={styles.dangerBtnText}>Annullér job</Text>
                    </View>
                  </TouchableOpacity>
                )}

                {P.canDeleteRequest && (
                  <TouchableOpacity
                    style={styles.dangerBtn}
                    onPress={onDeleteRequest}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <View style={styles.btnRow}>
                      <Ionicons name="trash-outline" size={18} color={styles._iconDanger.color} />
                      <Text style={styles.dangerBtnText}>Slet opgave</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* Sticky bottom bar */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomLeft}>
          <Text style={styles.bottomPrice}>{priceLabel}</Text>
          <Text style={styles.bottomSub} numberOfLines={1}>
            {deadlineLabel ? `Deadline: ${deadlineLabel}` : "Detaljer"}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.ctaBtn, saving && styles.ctaBtnDisabled]}
          onPress={onPrimaryPress}
          disabled={saving}
          activeOpacity={0.9}
        >
          <View style={styles.btnRow}>
            <Ionicons
              name={
                primaryCta.action === "bid"
                  ? "paper-plane-outline"
                  : primaryCta.action === "bids"
                  ? "pricetags-outline"
                  : primaryCta.action === "start"
                  ? "play-outline"
                  : primaryCta.action === "complete"
                  ? "checkmark-done-outline"
                  : primaryCta.action === "chat"
                  ? "chatbubble-ellipses-outline"
                  : primaryCta.action === "route"
                  ? "navigate-outline"
                  : "checkmark-outline"
              }
              size={18}
              color={styles._iconOnPrimary.color}
            />
            <Text style={styles.ctaBtnText}>{primaryCta.label}</Text>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}
