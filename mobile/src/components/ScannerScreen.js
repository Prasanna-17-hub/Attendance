import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { extractRollNumber, formatCheckInTime, shiftDateString } from '../utils/barcodeParser';

const BARCODE_TYPES = [
  'code128',
  'code39',
  'code93',
  'codabar',
  'itf14',
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'qr',
  'datamatrix'
];

const SCAN_COOLDOWN_MS = 3000;

export default function ScannerScreen({
  theme,
  selectedDate,
  todayDate,
  onChangeDate,
  onMarkRollNumber,
  lastFeedback,
  onDismissFeedback,
  onQuickAddRoll
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanMode, setScanMode] = useState('live'); // 'live' | 'photo'
  const [cameraActive, setCameraActive] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [manualRoll, setManualRoll] = useState('');
  const [cooldownRoll, setCooldownRoll] = useState(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });

  // Photo mode states
  const [capturedUri, setCapturedUri] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState(null);

  const cameraRef = useRef(null);
  const lastScanMapRef = useRef(new Map());
  const laserAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, { toValue: 1, duration: 1850, useNativeDriver: true }),
        Animated.timing(laserAnim, { toValue: 0, duration: 1850, useNativeDriver: true })
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [laserAnim]);

  const handleDetectedCode = (rawData, method = 'barcode') => {
    const extracted = extractRollNumber(rawData);
    const key = extracted || String(rawData).trim();
    const now = Date.now();
    const lastTs = lastScanMapRef.current.get(key);

    if (lastTs && now - lastTs < SCAN_COOLDOWN_MS) {
      return;
    }

    lastScanMapRef.current.set(key, now);
    setCooldownRoll(key);
    setTimeout(() => {
      setCooldownRoll((prev) => (prev === key ? null : prev));
    }, SCAN_COOLDOWN_MS);

    onMarkRollNumber(rawData, method);
  };

  const handleTakePictureAndScan = async () => {
    if (!cameraRef.current || photoBusy) return;
    setPhotoBusy(true);
    setPhotoMsg({ type: 'info', text: 'Reading barcode from photo...' });

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.92,
        skipProcessing: false
      });

      if (!photo?.uri) {
        setPhotoMsg({ type: 'error', text: 'Could not capture photo. Please try again.' });
        return;
      }

      setCapturedUri(photo.uri);
      const results = await scanFromURLAsync(photo.uri, BARCODE_TYPES);

      if (Array.isArray(results) && results.length > 0 && results[0]?.data) {
        setPhotoMsg({
          type: 'success',
          text: `Barcode read: ${results[0].data}`
        });
        handleDetectedCode(results[0].data, 'photo-capture');
      } else {
        setPhotoMsg({
          type: 'error',
          text: 'No barcode found. Move slightly back for sharp focus or turn on Flash, then retake.'
        });
      }
    } catch (err) {
      setPhotoMsg({
        type: 'error',
        text: err?.message || 'Error scanning photo.'
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleManualSubmit = () => {
    const value = manualRoll.trim();
    if (!value) return;
    onMarkRollNumber(value, 'manual');
    setManualRoll('');
  };

  const scanBoxHeight =
    viewportSize.height > 0
      ? Math.max(145, Math.min(200, Math.round(viewportSize.height * 0.52)))
      : 165;
  const topMaskHeight =
    viewportSize.height > 0
      ? Math.max(
          54,
          Math.round((viewportSize.height - scanBoxHeight - (scanMode === 'photo' ? 58 : 16)) / 2)
        )
      : 72;
  const bottomMaskHeight =
    viewportSize.height > 0
      ? Math.max(48, viewportSize.height - topMaskHeight - scanBoxHeight)
      : 90;

  const laserTranslateY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, scanBoxHeight - 14]
  });

  const cameraStyle =
    viewportSize.width > 0 && viewportSize.height > 0
      ? {
          position: 'absolute',
          top: 0,
          left: 0,
          width: viewportSize.width,
          height: viewportSize.height
        }
      : StyleSheet.absoluteFillObject;

  const formatDateDisplay = (isoDate) => {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const label = dt.toLocaleDateString(undefined, {
      weekday: 'short',
      day: '2-digit',
      month: 'short'
    });
    return isoDate === todayDate ? `${label} • Today` : label;
  };

  return (
    <View style={styles.container}>
      {/* Compact Top Controls: Date Strip + Mode Toggle */}
      <View style={styles.topControls}>
        <View style={[styles.dateStrip, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity
            onPress={() => onChangeDate(shiftDateString(selectedDate, -1))}
            style={styles.dateArrowBtn}
          >
            <Ionicons name="chevron-back" size={15} color={theme.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onChangeDate(todayDate)}
            activeOpacity={0.7}
            style={styles.dateCenter}
          >
            <Ionicons name="calendar-outline" size={14} color={theme.muted} />
            <Text style={[styles.dateText, { color: theme.text }]}>
              {formatDateDisplay(selectedDate)}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => onChangeDate(shiftDateString(selectedDate, 1))}
            style={styles.dateArrowBtn}
          >
            <Ionicons name="chevron-forward" size={15} color={theme.text} />
          </TouchableOpacity>
        </View>

        <View style={[styles.modeSwitch, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TouchableOpacity
            onPress={() => {
              setScanMode('live');
              setCapturedUri(null);
              setPhotoMsg(null);
              setCameraActive(true);
            }}
            activeOpacity={0.8}
            style={[styles.modeTab, scanMode === 'live' && { backgroundColor: theme.accent }]}
          >
            <Ionicons
              name="scan-outline"
              size={14}
              color={scanMode === 'live' ? '#FFFFFF' : theme.muted}
            />
            <Text
              style={[
                styles.modeTabText,
                { color: scanMode === 'live' ? '#FFFFFF' : theme.muted }
              ]}
            >
              Live Scan
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              setScanMode('photo');
              setCapturedUri(null);
              setPhotoMsg(null);
              setCameraActive(true);
            }}
            activeOpacity={0.8}
            style={[styles.modeTab, scanMode === 'photo' && { backgroundColor: theme.accent }]}
          >
            <Ionicons
              name="camera-outline"
              size={14}
              color={scanMode === 'photo' ? '#FFFFFF' : theme.muted}
            />
            <Text
              style={[
                styles.modeTabText,
                { color: scanMode === 'photo' ? '#FFFFFF' : theme.muted }
              ]}
            >
              Take Photo
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Flex-Fit Full-Page Camera Viewfinder */}
      <View style={[styles.cameraFrame, { borderColor: theme.border }]}>
        <View
          style={styles.viewport}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setViewportSize({ width, height });
            }
          }}
        >
          {!permission ? (
            <View style={styles.centerOverlay}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.overlaySubtitle}>Initializing camera...</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.centerOverlay}>
              <Ionicons name="camera-outline" size={34} color="#A1A1AA" />
              <Text style={styles.overlayTitle}>Camera Access Required</Text>
              <Text style={styles.overlaySubtitle}>
                Allow camera access to scan student ID card barcodes.
              </Text>
              <TouchableOpacity
                onPress={requestPermission}
                style={[styles.primaryCta, { backgroundColor: theme.accent }]}
              >
                <Text style={styles.primaryCtaText}>Enable Camera</Text>
              </TouchableOpacity>
            </View>
          ) : !cameraActive ? (
            <View style={styles.centerOverlay}>
              <Ionicons name="videocam-off-outline" size={34} color="#A1A1AA" />
              <Text style={styles.overlayTitle}>Camera Paused</Text>
              <TouchableOpacity
                onPress={() => setCameraActive(true)}
                style={[styles.primaryCta, { backgroundColor: theme.accent }]}
              >
                <Text style={styles.primaryCtaText}>Resume Camera</Text>
              </TouchableOpacity>
            </View>
          ) : scanMode === 'photo' && capturedUri ? (
            <Image
              source={{ uri: capturedUri }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="contain"
            />
          ) : (
            <View style={StyleSheet.absoluteFillObject}>
              <CameraView
                ref={cameraRef}
                style={cameraStyle}
                facing="back"
                enableTorch={torchOn}
                autofocus="off"
                barcodeScannerSettings={
                  scanMode === 'live' ? { barcodeTypes: BARCODE_TYPES } : undefined
                }
                onBarcodeScanned={
                  scanMode === 'live'
                    ? (event) => {
                        if (event?.data) {
                          handleDetectedCode(event.data, 'barcode');
                        }
                      }
                    : undefined
                }
              />

              {/* Exact-Pixel Centered Viewfinder Mask (Cannot Collapse on Android Fabric) */}
              {viewportSize.width > 0 && viewportSize.height > 0 && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: viewportSize.width,
                    height: viewportSize.height
                  }}
                >
                  <View style={[styles.maskBand, { height: topMaskHeight }]} />

                  <View style={{ height: scanBoxHeight, flexDirection: 'row' }}>
                    <View style={styles.maskSide} />
                    <View style={[styles.reticleBox, { height: scanBoxHeight }]}>
                      <View style={[styles.corner, styles.cornerTL]} />
                      <View style={[styles.corner, styles.cornerTR]} />
                      <View style={[styles.corner, styles.cornerBL]} />
                      <View style={[styles.corner, styles.cornerBR]} />

                      {scanMode === 'live' && (
                        <Animated.View
                          style={[
                            styles.laserLine,
                            { transform: [{ translateY: laserTranslateY }] }
                          ]}
                        />
                      )}
                    </View>
                    <View style={styles.maskSide} />
                  </View>

                  <View style={[styles.maskBottomBand, { height: bottomMaskHeight }]}>
                    <Text style={styles.reticleCaption}>
                      {cooldownRoll
                        ? `Scanned ${cooldownRoll} • Ready in 3s`
                        : scanMode === 'live'
                        ? 'Align ID barcode inside frame'
                        : 'Frame barcode and tap shutter'}
                    </Text>
                  </View>
                </View>
              )}

              {/* Floating Top Overlay Controls */}
              <View style={styles.floatingTopBar}>
                <View style={styles.liveTag}>
                  <View
                    style={[
                      styles.liveDot,
                      { backgroundColor: scanMode === 'live' ? '#10B981' : '#3B82F6' }
                    ]}
                  />
                  <Text style={styles.liveTagText}>
                    {scanMode === 'live' ? 'Auto Scan' : 'Photo Mode'}
                  </Text>
                </View>

                <View style={styles.floatingRightBtns}>
                  <TouchableOpacity
                    onPress={() => setTorchOn((t) => !t)}
                    activeOpacity={0.75}
                    style={[
                      styles.glassIconBtn,
                      torchOn && { backgroundColor: '#F59E0B' }
                    ]}
                  >
                    <Ionicons
                      name={torchOn ? 'flashlight' : 'flashlight-outline'}
                      size={18}
                      color={torchOn ? '#09090B' : '#FFFFFF'}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setCameraActive(false)}
                    activeOpacity={0.75}
                    style={styles.glassIconBtn}
                  >
                    <Ionicons name="pause" size={17} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Native Camera Shutter Ring for Photo Mode */}
              {scanMode === 'photo' && (
                <View style={styles.shutterContainer}>
                  <TouchableOpacity
                    disabled={photoBusy}
                    onPress={handleTakePictureAndScan}
                    activeOpacity={0.8}
                    style={styles.shutterOuter}
                  >
                    <View style={styles.shutterInner}>
                      {photoBusy && <ActivityIndicator color="#09090B" size="small" />}
                    </View>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Photo Result Bar */}
        {scanMode === 'photo' && (capturedUri || photoMsg) && (
          <View
            style={[
              styles.photoResultBar,
              { backgroundColor: theme.card, borderTopColor: theme.border }
            ]}
          >
            <Text
              style={[
                styles.photoMsgText,
                {
                  color:
                    photoMsg?.type === 'success'
                      ? theme.success
                      : photoMsg?.type === 'error'
                      ? theme.danger
                      : theme.text
                }
              ]}
            >
              {photoMsg?.text}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setCapturedUri(null);
                setPhotoMsg(null);
              }}
              style={[styles.retakeBtn, { backgroundColor: theme.surfaceAlt }]}
            >
              <Ionicons name="refresh" size={14} color={theme.text} />
              <Text style={[styles.retakeBtnText, { color: theme.text }]}>Retake</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Bottom Fixed Section: Feedback Card (when present) + Manual Entry */}
      <View style={styles.bottomSection}>
        {lastFeedback && (
          <View
            style={[
              styles.feedbackCard,
              {
                backgroundColor: theme.card,
                borderColor:
                  lastFeedback.status === 'marked'
                    ? theme.success
                    : lastFeedback.status === 'already_marked'
                    ? theme.warning
                    : theme.danger
              }
            ]}
          >
            {lastFeedback.status === 'marked' && (
              <View style={styles.feedbackRow}>
                <Ionicons name="checkmark-circle" size={22} color={theme.success} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feedbackName, { color: theme.text }]} numberOfLines={1}>
                    {lastFeedback.student?.name}
                  </Text>
                  <Text style={[styles.feedbackMeta, { color: theme.muted }]} numberOfLines={1}>
                    {lastFeedback.student?.rollNumber} •{' '}
                    {formatCheckInTime(lastFeedback.record?.timestamp)}
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
                  <Text style={[styles.statusPillText, { color: theme.success }]}>Present</Text>
                </View>
                <TouchableOpacity onPress={onDismissFeedback} hitSlop={8}>
                  <Ionicons name="close" size={16} color={theme.muted} />
                </TouchableOpacity>
              </View>
            )}

            {lastFeedback.status === 'already_marked' && (
              <View style={styles.feedbackRow}>
                <Ionicons name="alert-circle" size={22} color={theme.warning} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feedbackName, { color: theme.text }]} numberOfLines={1}>
                    {lastFeedback.student?.name}
                  </Text>
                  <Text style={[styles.feedbackMeta, { color: theme.muted }]} numberOfLines={1}>
                    {lastFeedback.student?.rollNumber} • Already Present
                  </Text>
                </View>
                <TouchableOpacity onPress={onDismissFeedback} hitSlop={8}>
                  <Ionicons name="close" size={16} color={theme.muted} />
                </TouchableOpacity>
              </View>
            )}

            {(lastFeedback.status === 'unknown' || lastFeedback.status === 'invalid') && (
              <View style={styles.feedbackRow}>
                <Ionicons name="close-circle" size={22} color={theme.danger} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feedbackName, { color: theme.text }]} numberOfLines={1}>
                    {lastFeedback.status === 'invalid'
                      ? 'Invalid Barcode'
                      : `${lastFeedback.rollNumber} Not Found`}
                  </Text>
                  <Text style={[styles.feedbackMeta, { color: theme.muted }]} numberOfLines={1}>
                    {lastFeedback.status === 'invalid'
                      ? `"${lastFeedback.rawText}" is not a valid roll number.`
                      : 'Not enrolled in Students list yet.'}
                  </Text>
                </View>
                {lastFeedback.status === 'unknown' && (
                  <TouchableOpacity
                    onPress={() => onQuickAddRoll(lastFeedback.rollNumber)}
                    style={[styles.quickAddBtn, { backgroundColor: theme.accent }]}
                  >
                    <Text style={styles.quickAddText}>Add</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={onDismissFeedback} hitSlop={8}>
                  <Ionicons name="close" size={16} color={theme.muted} />
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Minimal Roll Number Entry Bar */}
        <View style={[styles.manualBar, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <TextInput
            value={manualRoll}
            onChangeText={setManualRoll}
            placeholder="Roll no. (e.g. 2023PECCB246)"
            placeholderTextColor={theme.muted}
            autoCapitalize="characters"
            returnKeyType="done"
            onSubmitEditing={handleManualSubmit}
            style={[styles.manualInput, { color: theme.text }]}
          />
          <TouchableOpacity
            onPress={handleManualSubmit}
            activeOpacity={0.8}
            style={[styles.markBtn, { backgroundColor: theme.accent }]}
          >
            <Text style={styles.markBtnText}>Mark</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: 10 },

  topControls: { gap: 8 },
  dateStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 11,
    borderWidth: 1,
    paddingVertical: 4,
    paddingHorizontal: 6
  },
  dateArrowBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dateCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  dateText: { fontSize: 13, fontWeight: '600' },

  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 11,
    borderWidth: 1,
    padding: 3,
    gap: 4
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8
  },
  modeTabText: { fontSize: 12.5, fontWeight: '600' },

  cameraFrame: {
    flex: 1,
    minHeight: 220,
    maxHeight: 370,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#000000'
  },
  viewport: {
    flex: 1,
    backgroundColor: '#000000',
    overflow: 'hidden',
    position: 'relative'
  },
  centerOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#111114'
  },
  overlayTitle: { color: '#FAFAFA', fontSize: 15, fontWeight: '700', marginTop: 10 },
  overlaySubtitle: {
    color: '#A1A1AA',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 250
  },
  primaryCta: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10
  },
  primaryCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },

  maskBand: {
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.45)'
  },
  maskSide: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)'
  },
  reticleBox: {
    width: '82%',
    position: 'relative',
    backgroundColor: 'transparent'
  },
  maskBottomBand: {
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    paddingTop: 12
  },
  corner: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderColor: '#FFFFFF'
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 8 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 8 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 8 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 8 },
  laserLine: {
    height: 2,
    width: '92%',
    alignSelf: 'center',
    backgroundColor: 'rgba(59, 130, 246, 0.95)',
    borderRadius: 2
  },
  reticleCaption: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 12,
    fontWeight: '500',
    backgroundColor: 'rgba(9, 9, 11, 0.55)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden'
  },

  floatingTopBar: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(9, 9, 11, 0.65)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  liveTagText: { color: '#FAFAFA', fontSize: 11, fontWeight: '600' },
  floatingRightBtns: { flexDirection: 'row', gap: 8 },
  glassIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(9, 9, 11, 0.65)',
    alignItems: 'center',
    justifyContent: 'center'
  },

  shutterContainer: {
    position: 'absolute',
    bottom: 14,
    left: 0,
    right: 0,
    alignItems: 'center'
  },
  shutterOuter: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 3.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)'
  },
  shutterInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center'
  },

  photoResultBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 10,
    borderTopWidth: 1
  },
  photoMsgText: { flex: 1, fontSize: 12, fontWeight: '600' },
  retakeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8
  },
  retakeBtnText: { fontSize: 12, fontWeight: '600' },

  bottomSection: { gap: 8 },
  feedbackCard: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  feedbackRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  feedbackName: { fontSize: 14, fontWeight: '700' },
  feedbackMeta: { fontSize: 11.5, marginTop: 1 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  quickAddBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8
  },
  quickAddText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },

  manualBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 13,
    paddingRight: 5,
    paddingVertical: 5,
    gap: 8
  },
  manualInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 7
  },
  markBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9
  },
  markBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' }
});
