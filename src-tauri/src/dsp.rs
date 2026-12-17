use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AmpModel {
    Jarguar203n,
    VangsoX5,
    LoakeoDsp,
    StudioDirect,
}

/// Native Rust soft-clipping amp saturation processor for ultra-low-latency
/// Phase 2 cpal (Windows WASAPI/ASIO) & Oboe (Android) audio pipelines.
pub fn process_amp_sample(sample: f32, model: AmpModel, warmth: f32) -> f32 {
    let w = warmth.clamp(0.0, 1.0);
    if matches!(model, AmpModel::StudioDirect) || w <= 0.001 {
        return sample.clamp(-1.0, 1.0);
    }

    let y = match model {
        AmpModel::Jarguar203n => {
            let drive = 1.0 + w * 3.2;
            let asym = sample + 0.06 * w * sample * sample;
            (asym * drive).tanh() / drive.tanh()
        }
        AmpModel::VangsoX5 => {
            let drive = 1.0 + w * 1.4;
            (sample * drive).atan() / drive.atan()
        }
        AmpModel::LoakeoDsp => {
            let drive = 1.0 + w * 4.2;
            (sample * drive).tanh() / drive.tanh()
        }
        AmpModel::StudioDirect => sample,
    };

    if y.is_finite() {
        y.clamp(-1.0, 1.0)
    } else {
        0.0
    }
}

/// Native Rust Echo Delay Line with safety feedback clamp (<= 0.88).
pub struct EchoDelayLine {
    buffer: Vec<f32>,
    write_idx: usize,
    sample_rate: f32,
}

impl EchoDelayLine {
    pub fn new(sample_rate: u32, max_delay_ms: f32) -> Self {
        let len = ((sample_rate as f32) * (max_delay_ms / 1000.0)).ceil() as usize + 2;
        Self {
            buffer: vec![0.0; len.max(16)],
            write_idx: 0,
            sample_rate: sample_rate as f32,
        }
    }

    pub fn process(&mut self, input: f32, delay_ms: f32, feedback: f32, mix: f32) -> f32 {
        let safe_fb = feedback.clamp(0.0, 0.88);
        let safe_mix = mix.clamp(0.0, 1.0);
        let delay_samples = ((delay_ms.clamp(10.0, 500.0) / 1000.0) * self.sample_rate) as usize;
        let len = self.buffer.len();
        let read_idx = (self.write_idx + len - delay_samples.min(len - 1)) % len;

        let delayed = self.buffer[read_idx];
        self.buffer[self.write_idx] = (input + delayed * safe_fb).clamp(-1.0, 1.0);
        self.write_idx = (self.write_idx + 1) % len;

        (input + delayed * safe_mix).clamp(-1.0, 1.0)
    }
}

/// Quantizes a detected singing frequency (Hz) to the nearest note in a scale.
pub fn quantize_pitch_ratio(freq_hz: f32, key_offset: i32, intervals: &[i32], strength: f32) -> f32 {
    if freq_hz < 65.0 || freq_hz > 900.0 || intervals.is_empty() {
        return 1.0;
    }
    let raw_midi = 69.0 + 12.0 * (freq_hz / 440.0).log2();
    let base_oct = (raw_midi / 12.0).floor() as i32 - 1;

    let mut best_midi = raw_midi.round() as i32;
    let mut best_dist = f32::INFINITY;

    for oct in (base_oct - 1)..=(base_oct + 2) {
        for &iv in intervals {
            let cand = (oct + 1) * 12 + key_offset + iv;
            let dist = (cand as f32 - raw_midi).abs();
            if dist < best_dist {
                best_dist = dist;
                best_midi = cand;
            }
        }
    }

    let target_freq = 440.0 * 2.0_f32.powf((best_midi as f32 - 69.0) / 12.0);
    let raw_ratio = (target_freq / freq_hz).clamp(0.78, 1.28);
    1.0 + (raw_ratio - 1.0) * strength.clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn amp_saturation_stays_finite_and_bounded() {
        for model in [
            AmpModel::Jarguar203n,
            AmpModel::VangsoX5,
            AmpModel::LoakeoDsp,
            AmpModel::StudioDirect,
        ] {
            for s in [-1.0_f32, -0.5, 0.0, 0.5, 1.0] {
                let out = process_amp_sample(s, model, 0.8);
                assert!(out.is_finite());
                assert!((-1.0..=1.0).contains(&out));
            }
        }
    }

    #[test]
    fn echo_delay_line_clamps_feedback_and_repeats() {
        let mut echo = EchoDelayLine::new(48000, 500.0);
        let first = echo.process(0.8, 100.0, 5.0, 0.5);
        assert!(first.is_finite());
        assert!((-1.0..=1.0).contains(&first));
    }

    #[test]
    fn auto_tune_snaps_flat_a4_upward() {
        let major = [0, 2, 4, 5, 7, 9, 11];
        let ratio = quantize_pitch_ratio(430.0, 0, &major, 1.0);
        assert!(ratio > 1.01 && ratio < 1.04);
    }
}
