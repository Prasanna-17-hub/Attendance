import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

const BARCODE_BARS = [3, 1.5, 4, 2, 1.5, 3.5, 2, 4, 1.5, 3, 2, 4, 1.5, 2.5];

export default function LaunchScreen({ theme, darkMode, statusText }) {
  // Entrance choreo
  const headerFade = useRef(new Animated.Value(0)).current;
  const headerY = useRef(new Animated.Value(-12)).current;
  const heroFade = useRef(new Animated.Value(0)).current;
  const heroScale = useRef(new Animated.Value(0.86)).current;
  const textFade = useRef(new Animated.Value(0)).current;
  const textY = useRef(new Animated.Value(16)).current;
  const footerFade = useRef(new Animated.Value(0)).current;

  // Continuous animations
  const orbitAnim = useRef(new Animated.Value(0)).current;
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const laserAnim = useRef(new Animated.Value(0)).current;
  const syncSpin = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Staggered entrance
    Animated.sequence([
      Animated.parallel([
        Animated.timing(headerFade, {
          toValue: 1,
          duration: 400,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(headerY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(heroFade, {
          toValue: 1,
          duration: 480,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.spring(heroScale, {
          toValue: 1,
          friction: 6,
          tension: 60,
          useNativeDriver: true
        })
      ]),
      Animated.parallel([
        Animated.timing(textFade, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(textY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        }),
        Animated.timing(footerFade, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true
        })
      ])
    ]).start();

    // Smooth progress fill
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 2100,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false
    }).start();

    // Orbital ring rotation
    const orbitLoop = Animated.loop(
      Animated.timing(orbitAnim, {
        toValue: 1,
        duration: 6000,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );

    // Laser beam sweep inside emblem
    const laserLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1050,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1050,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true
        })
      ])
    );

    // Expanding radar ripples
    const ripple1Loop = Animated.loop(
      Animated.timing(ripple1, {
        toValue: 1,
        duration: 2200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      })
    );

    let ripple2Loop = null;
    const ripple2Timer = setTimeout(() => {
      ripple2Loop = Animated.loop(
        Animated.timing(ripple2, {
          toValue: 1,
          duration: 2200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true
        })
      );
      ripple2Loop.start();
    }, 1100);

    // Progress shimmer + sync icon spin
    const spinLoop = Animated.loop(
      Animated.timing(syncSpin, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );

    const shimmerLoop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: true
      })
    );

    orbitLoop.start();
    laserLoop.start();
    ripple1Loop.start();
    spinLoop.start();
    shimmerLoop.start();

    return () => {
      clearTimeout(ripple2Timer);
      orbitLoop.stop();
      laserLoop.stop();
      ripple1Loop.stop();
      ripple2Loop?.stop();
      spinLoop.stop();
      shimmerLoop.stop();
    };
  }, [
    headerFade,
    headerY,
    heroFade,
    heroScale,
    textFade,
    textY,
    footerFade,
    orbitAnim,
    ripple1,
    ripple2,
    laserAnim,
    syncSpin,
    progressAnim,
    shimmerAnim
  ]);

  const orbitRotate = orbitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  const syncRotate = syncSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg']
  });

  const laserY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, 18]
  });

  const makeRippleStyle = (anim) => ({
    opacity: anim.interpolate({
      inputRange: [0, 0.3, 1],
      outputRange: [0.45, 0.25, 0]
    }),
    transform: [
      {
        scale: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.9, 1.65]
        })
      }
    ]
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['8%', '100%']
  });

  const shimmerX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-80, 280]
  });

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <StatusBar style={darkMode ? 'light' : 'dark'} translucent />

      {/* Top Institutional Eyebrow */}
      <Animated.View
        style={[
          styles.topBadge,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
            opacity: headerFade,
            transform: [{ translateY: headerY }]
          }
        ]}
      >
        <View style={[styles.topDot, { backgroundColor: theme.accent }]} />
        <Text style={[styles.topBadgeText, { color: theme.muted }]}>
          PANIMALAR ENGINEERING COLLEGE
        </Text>
      </Animated.View>

      {/* Center Hero with Radar Ripples, Rotating Orbit & Sweeping Barcode Laser */}
      <View style={styles.centerBlock}>
        <Animated.View
          style={[
            styles.emblemStage,
            { opacity: heroFade, transform: [{ scale: heroScale }] }
          ]}
        >
          <Animated.View
            style={[
              styles.rippleRing,
              { borderColor: theme.accent },
              makeRippleStyle(ripple1)
            ]}
          />
          <Animated.View
            style={[
              styles.rippleRing,
              { borderColor: theme.accent },
              makeRippleStyle(ripple2)
            ]}
          />

          {/* Orbital Dashed Ring */}
          <Animated.View
            style={[
              styles.orbitRing,
              {
                borderColor: theme.border,
                transform: [{ rotate: orbitRotate }]
              }
            ]}
          >
            <View style={[styles.orbitNode, { backgroundColor: theme.accent }]} />
          </Animated.View>

          {/* Glass Scanner Tile with Animated Barcode + Laser Sweep */}
          <View
            style={[
              styles.scannerTile,
              {
                backgroundColor: theme.card,
                borderColor: theme.border
              }
            ]}
          >
            <View style={[styles.corner, styles.cornerTL, { borderColor: theme.accent }]} />
            <View style={[styles.corner, styles.cornerTR, { borderColor: theme.accent }]} />
            <View style={[styles.corner, styles.cornerBL, { borderColor: theme.accent }]} />
            <View style={[styles.corner, styles.cornerBR, { borderColor: theme.accent }]} />

            <View style={styles.barcodeRow}>
              {BARCODE_BARS.map((w, idx) => (
                <View
                  key={idx}
                  style={{
                    width: w,
                    height: 30,
                    borderRadius: 1,
                    backgroundColor: theme.text,
                    opacity: 0.9
                  }}
                />
              ))}
            </View>

            <Animated.View
              style={[
                styles.heroLaser,
                {
                  backgroundColor: '#3B82F6',
                  shadowColor: '#3B82F6',
                  transform: [{ translateY: laserY }]
                }
              ]}
            />
          </View>
        </Animated.View>

        <Animated.View
          style={[
            styles.titleGroup,
            { opacity: textFade, transform: [{ translateY: textY }] }
          ]}
        >
          <Text style={[styles.appName, { color: theme.text }]}>Smart Attendance</Text>

          <View style={[styles.deptPill, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="school-outline" size={14} color={theme.accent} />
            <Text style={[styles.deptText, { color: theme.text }]}>
              Department of CSBS
            </Text>
          </View>

          <Text style={[styles.tagline, { color: theme.muted }]}>
            Fast 1D ID Card Scanner & Attendance Sync
          </Text>
        </Animated.View>
      </View>

      {/* Bottom Animated Status Card */}
      <Animated.View
        style={[
          styles.footerCard,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
            opacity: footerFade
          }
        ]}
      >
        <View style={styles.footerRow}>
          <View style={styles.statusLeft}>
            <Animated.View style={{ transform: [{ rotate: syncRotate }] }}>
              <Ionicons name="sync-outline" size={14} color={theme.accent} />
            </Animated.View>
            <Text style={[styles.statusText, { color: theme.text }]}>
              {statusText || 'Connecting to Smart_Attendance...'}
            </Text>
          </View>
          <Text style={[styles.versionText, { color: theme.muted }]}>CSBS</Text>
        </View>

        <View style={[styles.progressTrack, { backgroundColor: theme.surfaceAlt }]}>
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: theme.accent, width: progressWidth }
            ]}
          >
            <Animated.View
              style={[
                styles.shimmerGlint,
                { transform: [{ translateX: shimmerX }] }
              ]}
            />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 40
  },
  topBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1
  },
  topDot: {
    width: 6,
    height: 6,
    borderRadius: 3
  },
  topBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1
  },

  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  emblemStage: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24
  },
  rippleRing: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 34,
    borderWidth: 1.5
  },
  orbitRing: {
    position: 'absolute',
    width: 128,
    height: 128,
    borderRadius: 38,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center'
  },
  orbitNode: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: -4.5
  },
  scannerTile: {
    width: 96,
    height: 96,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#2563EB',
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6
  },
  corner: {
    position: 'absolute',
    width: 14,
    height: 14
  },
  cornerTL: { top: 10, left: 10, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 5 },
  cornerTR: { top: 10, right: 10, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 5 },
  cornerBL: { bottom: 10, left: 10, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 5 },
  cornerBR: { bottom: 10, right: 10, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 5 },
  barcodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.2
  },
  heroLaser: {
    position: 'absolute',
    width: 68,
    height: 2.5,
    borderRadius: 2,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4
  },

  titleGroup: {
    alignItems: 'center'
  },
  appName: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6
  },
  deptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 12
  },
  deptText: {
    fontSize: 12.5,
    fontWeight: '600'
  },
  tagline: {
    fontSize: 13,
    fontWeight: '400',
    marginTop: 10
  },

  footerCard: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600'
  },
  versionText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5
  },
  progressTrack: {
    width: '100%',
    height: 5,
    borderRadius: 999,
    overflow: 'hidden'
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden'
  },
  shimmerGlint: {
    width: 60,
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.4)'
  }
});
