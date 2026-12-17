--!nocheck
-- ============================================================================
--  CINEMATIC HERO — دخول سينمائي لماب Roblox
--  اللصق: تبويب Script → Command Bar → فعّل Multi-line → الصق → Run
--  بعدها اضغط Play (F5) وشوف المدخل: كاميرا مدارية، هالة، موجات صدمة،
--  جزيئات، وميض، عنوان، واهتزاز كاميرا.
--  كل شي يشتغل من طرف العميل (LocalScript) — يعني كل لاعب يشوفه عند نفسه.
-- ============================================================================

local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local StarterPlayer = game:GetService("StarterPlayer")

local V3, C3, CF = Vector3.new, Color3.fromRGB, CFrame.new

-- تنظيف النسخة القديمة
local old = Workspace:FindFirstChild("CinematicStage")
if old then
	old:Destroy()
end
local oldScript = StarterPlayer:FindFirstChild("StarterPlayerScripts")
	if oldScript then
		local ls = oldScript:FindFirstChild("CinematicShow")
		if ls then
			ls:Destroy()
		end
	end

local stage = Instance.new("Folder")
stage.Name = "CinematicStage"
stage.Parent = Workspace

local function part(name, size, pos, color, material, parent)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Size = size
	p.Position = pos
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent or stage
	return p
end

-- ======================= الأرض =======================
part("Ground", V3(320, 2, 320), V3(0, -1, 0), C3(18, 20, 28), Enum.Material.Slate)
part("FloorRing", V3(120, 0.2, 120), V3(0, 0.06, 0), C3(40, 44, 58), Enum.Material.Marble)
local glow = part("GroundGlow", V3(0.4, 74, 74), V3(0, 0.2, 0), C3(90, 210, 255), Enum.Material.Neon)
glow.Shape = Enum.PartType.Cylinder
glow.CFrame = CF(V3(0, 0.2, 0)) * CFrame.Angles(0, 0, math.rad(90))
glow.Transparency = 0.45

-- ======================= البطل (تمثال بأسلوب أنمي) =======================
local hero = Instance.new("Model")
hero.Name = "Hero"
hero.Parent = stage

local dark = C3(26, 28, 38)
local trim = C3(120, 210, 255)
local accent = C3(255, 196, 120)

part("Torso", V3(4.4, 5.6, 2.2), V3(0, 9.4, 0), dark, Enum.Material.Metal, hero)
part("Chest", V3(3.2, 1.2, 0.5), V3(0, 10.6, 1.2), trim, Enum.Material.Neon, hero)
part("Hips", V3(3.6, 1.4, 2), V3(0, 6.2, 0), dark, Enum.Material.Metal, hero)

local head = part("Head", V3(2.6, 2.6, 2.6), V3(0, 13.4, 0), dark, Enum.Material.Metal, hero)
head.Shape = Enum.PartType.Ball

-- عينان مضيئتان
for _, sx in ipairs({ -0.6, 0.6 }) do
	local eye = part("Eye", V3(0.55, 0.35, 0.2), V3(sx, 13.6, 1.28), trim, Enum.Material.Neon, hero)
	eye.CFrame = CF(V3(sx, 13.6, 1.28)) * CFrame.Angles(0, 0, 0)
end

-- ذراعان مرفوعتان قليلًا (وقفة قوة)
local function limb(name, size, pos, rotZ, color, mat)
	local p = part(name, size, pos, color, mat, hero)
	p.CFrame = CF(pos) * CFrame.Angles(0, 0, math.rad(rotZ))
	return p
end
limb("ArmL", V3(1.4, 5.8, 1.4), V3(-3.1, 10.2, 0), 12, dark, Enum.Material.Metal)
limb("ArmR", V3(1.4, 5.8, 1.4), V3(3.1, 10.2, 0), -12, dark, Enum.Material.Metal)
limb("ForeL", V3(1.3, 4.4, 1.3), V3(-3.9, 6.4, 0.6), 18, dark, Enum.Material.Metal)
limb("ForeR", V3(1.3, 4.4, 1.3), V3(3.9, 6.4, 0.6), -18, dark, Enum.Material.Metal)
limb("LegL", V3(1.7, 6, 1.7), V3(-1.1, 3.1, 0), -3, dark, Enum.Material.Metal)
limb("LegR", V3(1.7, 6, 1.7), V3(1.1, 3.1, 0), 3, dark, Enum.Material.Metal)
limb("GlowL", V3(0.35, 4.6, 0.35), V3(-3.95, 6.4, 0.7), 18, trim, Enum.Material.Neon)
limb("GlowR", V3(0.35, 4.6, 0.35), V3(3.95, 6.4, 0.7), -18, trim, Enum.Material.Neon)

-- عباءة خلفية
local cape = part("Cape", V3(6.4, 8.2, 0.4), V3(0, 8.6, -1.7), C3(16, 18, 26), Enum.Material.Slate, hero)
cape.CFrame = CF(V3(0, 8.6, -1.7)) * CFrame.Angles(math.rad(-8), 0, 0)

local shoulders = part("Shoulders", V3(6.2, 0.6, 2), V3(0, 12, 0), accent, Enum.Material.Neon, hero)
shoulders.Transparency = 0.15

-- ======================= الهالة =======================
local halo = part("Halo", V3(0.6, 34, 34), V3(0, 10.5, -2.6), C3(120, 220, 255), Enum.Material.Neon)
halo.Shape = Enum.PartType.Cylinder
halo.CFrame = CF(V3(0, 10.5, -2.6)) * CFrame.Angles(0, math.rad(90), 0)
halo.Transparency = 0.25

-- ======================= قلب الطاقة + الجزيئات =======================
local core = part("Core", V3(6, 6, 6), V3(0, 10.2, 0), C3(150, 235, 255), Enum.Material.Neon)
core.Shape = Enum.PartType.Ball
core.Transparency = 0.35

local sparks
pcall(function()
	sparks = Instance.new("ParticleEmitter")
	sparks.Name = "Sparks"
sparks.Texture = "rbxasset://textures/particles/sparkles_main.dds"
sparks.Rate = 90
sparks.Lifetime = NumberRange.new(0.6, 1.6)
sparks.Speed = NumberRange.new(2, 9)
sparks.SpreadAngle = Vector2.new(180, 180)
sparks.Size = NumberSequence.new({
	NumberSequenceKeypoint.new(0, 0.4),
	NumberSequenceKeypoint.new(1, 0),
})
sparks.Transparency = NumberSequence.new({
	NumberSequenceKeypoint.new(0, 0.1),
	NumberSequenceKeypoint.new(1, 1),
})
sparks.Color = ColorSequence.new(C3(170, 240, 255), C3(255, 225, 170))
sparks.LightEmission = 1
sparks.Enabled = false
sparks.Parent = core
end)

local smoke
pcall(function()
	smoke = Instance.new("ParticleEmitter")
	smoke.Name = "Smoke"
smoke.Texture = "rbxasset://textures/particles/smoke_main.dds"
smoke.Rate = 22
smoke.Lifetime = NumberRange.new(2, 4)
smoke.Speed = NumberRange.new(0.5, 2)
smoke.SpreadAngle = Vector2.new(60, 60)
smoke.Size = NumberSequence.new({
	NumberSequenceKeypoint.new(0, 4),
	NumberSequenceKeypoint.new(1, 12),
})
smoke.Transparency = NumberSequence.new({
	NumberSequenceKeypoint.new(0, 0.75),
	NumberSequenceKeypoint.new(1, 1),
})
smoke.Color = ColorSequence.new(C3(120, 160, 200))
smoke.LightEmission = 0.4
smoke.Parent = glow
end)

-- ======================= أشعة دوّارة =======================
local beams = Instance.new("Folder")
beams.Name = "Beams"
beams.Parent = stage
for i = 1, 7 do
	local b = Instance.new("Part")
	b.Name = "Beam" .. i
	b.Anchored = true
	b.CanCollide = false
	b.CanQuery = false
	b.Material = Enum.Material.Neon
	b.Color = (i % 2 == 0) and C3(150, 235, 255) or C3(255, 205, 140)
	b.Size = V3(0.45, 0.45, 16 + (i % 3) * 6)
	b.Transparency = 0.35
	b:SetAttribute("radius", 9 + (i % 4) * 3)
	b:SetAttribute("speed", 0.5 + (i % 5) * 0.22)
	b.CFrame = CF(V3(0, 1, 0))
	b.Parent = beams
end

-- ======================= أعمدة محيطة =======================
for i = 1, 8 do
	local a = (i / 8) * math.pi * 2
	local p = part("Pillar" .. i, V3(2.4, 30, 2.4),
		V3(math.cos(a) * 46, 15, math.sin(a) * 46), C3(30, 34, 46), Enum.Material.Slate)
	local cap = part("PillarCap" .. i, V3(3, 1, 3),
		V3(math.cos(a) * 46, 30, math.sin(a) * 46), C3(120, 210, 255), Enum.Material.Neon)
	cap.Transparency = 0.2
	local light = Instance.new("PointLight")
	light.Color = C3(120, 210, 255)
	light.Brightness = 1.6
	light.Range = 34
	light.Parent = cap
end

-- ======================= الإضاءة السينمائية =======================
Lighting.ClockTime = 0.2
Lighting.Brightness = 1.1
Lighting.GlobalShadows = true
Lighting.EnvironmentDiffuseScale = 0.3
Lighting.EnvironmentSpecularScale = 0.35
Lighting.Ambient = C3(18, 20, 34)
Lighting.OutdoorAmbient = C3(24, 26, 44)

local function ensure(className, name)
	local found = Lighting:FindFirstChild(name)
	if found and found.ClassName == className then
		return found
	end
	local ok, inst = pcall(function()
		return Instance.new(className)
	end)
	if not ok or not inst then
		warn("هذا الإصدار ما يدعم " .. className .. " — بنكمل بدونه")
		return nil
	end
	inst.Name = name
	inst.Parent = Lighting
	return inst
end

local bloom = ensure("BloomEffect", "CinematicBloom")
if bloom then
	bloom.Intensity = 0.9
	bloom.Size = 34
	bloom.Threshold = 0.8
end

local cc = ensure("ColorCorrectionEffect", "CinematicColor")
if cc then
	cc.TintColor = C3(226, 238, 255)
	cc.Saturation = 0.12
	cc.Contrast = 0.06
end

local dof = ensure("DepthOfFieldEffect", "CinematicDoF")
if dof then
	dof.FocusDistance = 55
	dof.InFocusRadius = 34
	dof.NearIntensity = 0.35
	dof.FarIntensity = 0.55
end

local atmo = ensure("Atmosphere", "CinematicAtmosphere")
if atmo then
	atmo.Density = 0.44
	atmo.Offset = 0.1
	atmo.Color = C3(120, 150, 200)
	atmo.Decay = C3(30, 34, 70)
	atmo.Glare = 0.6
	atmo.Haze = 2.2
end

-- ======================= سكربت السينما (LocalScript) =======================
local runtime = [[
--!nocheck
-- CinematicShow: تشغيل الدخول السينمائي (يشتغل في LocalScript داخل StarterPlayerScripts)
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")

local player = Players.LocalPlayer
local cam = workspace.CurrentCamera
local scene = workspace:WaitForChild("CinematicStage", 15)
if not scene then
	return
end

local hero = scene:WaitForChild("Hero")
local halo = scene:WaitForChild("Halo")
local core = scene:WaitForChild("Core")
local ringsFolder = scene:WaitForChild("Rings")
local beams = scene:WaitForChild("Beams")
local glow = scene:WaitForChild("GroundGlow")

-- ======================= واجهة العنوان =======================
local gui = Instance.new("ScreenGui")
gui.Name = "CinematicUI"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.DisplayOrder = 50
gui.Parent = player:WaitForChild("PlayerGui")

local fade = Instance.new("Frame")
fade.Size = UDim2.fromScale(1, 1)
fade.BackgroundColor3 = Color3.new(0, 0, 0)
fade.BackgroundTransparency = 0
fade.BorderSizePixel = 0
fade.ZIndex = 10
fade.Parent = gui

local title = Instance.new("TextLabel")
title.AnchorPoint = Vector2.new(0.5, 0.5)
title.Position = UDim2.fromScale(0.5, 0.44)
title.Size = UDim2.fromScale(1, 0.16)
title.BackgroundTransparency = 1
title.Font = Enum.Font.GothamBlack
title.TextScaled = true
title.TextColor3 = Color3.fromRGB(255, 255, 255)
title.TextTransparency = 1
title.TextStrokeTransparency = 1
title.Text = "ANIME  CLASH"
title.ZIndex = 11
title.Parent = gui

local sub = Instance.new("TextLabel")
sub.AnchorPoint = Vector2.new(0.5, 0.5)
sub.Position = UDim2.fromScale(0.5, 0.56)
sub.Size = UDim2.fromScale(1, 0.05)
sub.BackgroundTransparency = 1
sub.Font = Enum.Font.GothamMedium
sub.TextScaled = true
sub.TextColor3 = Color3.fromRGB(180, 230, 255)
sub.TextTransparency = 1
sub.Text = "THE  ARENA  OPENS"
sub.ZIndex = 11
sub.Parent = gui

local flash = Instance.new("Frame")
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 12
flash.Parent = gui

-- ======================= إعداد الكاميرا =======================
cam.CameraType = Enum.CameraType.Scriptable
local baseCF = CFrame.lookAt(Vector3.new(0, 6, 62), Vector3.new(0, 8, 0))
cam.CFrame = baseCF
cam.FieldOfView = 70

local shake = 0
local function makeRings()
	local function ring(radius, thickness, color, life, delay)
		task.delay(delay, function()
			local p = Instance.new("Part")
			p.Shape = Enum.PartType.Cylinder
			p.Anchored = true
			p.CanCollide = false
			p.CanQuery = false
			p.CanTouch = false
			p.Material = Enum.Material.Neon
			p.Color = color
			p.Transparency = 0.15
			p.Size = Vector3.new(thickness, 4, 4)
			p.CFrame = CFrame.new(Vector3.new(0, 1.2, 0)) * CFrame.Angles(0, 0, math.rad(90))
			p.Parent = scene
			local t = TweenService:Create(p, TweenInfo.new(life, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), {
				Size = Vector3.new(thickness, radius * 2, radius * 2),
				Transparency = 1,
			})
			t:Play()
			task.delay(life + 0.1, function()
				p:Destroy()
			end)
		end)
	end
	for i = 1, 5 do
		ring(26 + i * 6, 0.8, Color3.fromRGB(140, 230, 255), 2.4, 1.6 + i * 0.35)
	end
	ring(40, 1.4, Color3.fromRGB(255, 220, 140), 3.0, 2.1)
end

local time = 0
local startClock = os.clock()
local sparks = core and core:FindFirstChildWhichIsA("ParticleEmitter")

RunService.RenderStepped:Connect(function(dt)
	time = time + dt
	local t = os.clock() - startClock

	-- اهتزاز الكاميرا
	local s = shake
	local jitter = CFrame.new(
		(math.noise(t * 6) * s),
		(math.noise(t * 6 + 100) * s),
		(math.noise(t * 6 + 200) * s)
	) * CFrame.Angles(0, 0, math.noise(t * 4) * s * 0.02)

	-- حركة مدارية بطيئة + دفعة داخل
	local orbit = math.rad(-18 + t * 3.2)
	local dist = 62 - math.min(t * 3.4, 34)
	local height = 6 + math.sin(t * 0.6) * 3 + math.min(t * 0.9, 9)
	local target = Vector3.new(0, 9 + math.min(t * 0.6, 6), 0)
	local pos = Vector3.new(math.sin(orbit) * dist, height, math.cos(orbit) * dist)
	cam.CFrame = CFrame.lookAt(pos, target) * jitter

	-- نبض الهالة والحلقة المركزية
	if halo then
		halo.CFrame = CFrame.new(halo.Position) * CFrame.Angles(0, math.rad(90), t * 0.6)
		local pulse = 1 + math.sin(t * 2.4) * 0.03
		halo.Size = Vector3.new(0.6, 34 * pulse, 34 * pulse)
	end
	if core then
		local pulse = 1 + math.sin(t * 5.2) * 0.12
		core.Size = Vector3.new(6, 6, 6) * pulse
	end
	if beams then
		for _, b in ipairs(beams:GetChildren()) do
			if b:IsA("BasePart") then
				local r = b:GetAttribute("radius") or 10
				local sp = b:GetAttribute("speed") or 1
				local a = t * sp
				b.CFrame = CFrame.new(Vector3.new(math.cos(a) * r, 1 + math.sin(t * 1.5 + r) * 1.2, math.sin(a) * r))
					* CFrame.Angles(0, -a, math.rad(18))
			end
		end
	end
	if glow then
		glow.Transparency = 0.35 + math.sin(t * 1.7) * 0.12
	end

	-- عدسة أوسع في البداية ثم أضيق (زوم سينمائي)
	if t < 4 then
		cam.FieldOfView = 74 - t * 4
	else
		cam.FieldOfView = 58 + math.sin(t) * 1.5
	end
end)

-- ======================= الخط الزمني =======================
task.spawn(function()
	-- 0.0 → 1.0 : ظهور من الظلام
	TweenService:Create(fade, TweenInfo.new(1.0), { BackgroundTransparency = 1 }):Play()
	task.wait(0.6)

	-- 1.6 : أول موجة صدمة + اهتزاز
	task.wait(1.0)
	shake = 0.6
	makeRings()
	TweenService:Create(cam, TweenInfo.new(0.6), { FieldOfView = 52 }):Play()
	task.delay(0.5, function()
		shake = 0
	end)

	-- 3.0 : وميض + تفعيل الجزيئات
	task.wait(1.4)
	flash.BackgroundTransparency = 0.0
	TweenService:Create(flash, TweenInfo.new(0.45), { BackgroundTransparency = 1 }):Play()
	if sparks then
		sparks.Enabled = true
		sparks:Emit(320)
	end
	shake = 1.2
	task.delay(0.35, function()
		shake = 0
	end)

	-- 4.2 : تكبير الإضاءة (بلوم)
	local bloom = Lighting:FindFirstChild("CinematicBloom")
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(1.2), { Intensity = 2.4 }):Play()
	end
	local cc = Lighting:FindFirstChild("CinematicColor")
	if cc then
		TweenService:Create(cc, TweenInfo.new(1.2), { Saturation = 0.45, Contrast = 0.2 }):Play()
	end

	-- 6.0 : العنوان
	task.wait(1.8)
	title.TextTransparency = 1
	title.TextStrokeTransparency = 1
	sub.TextTransparency = 1
	TweenService:Create(title, TweenInfo.new(0.8, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		TextTransparency = 0,
		TextStrokeTransparency = 0.55,
	}):Play()
	task.wait(0.5)
	TweenService:Create(sub, TweenInfo.new(0.8), { TextTransparency = 0.15 }):Play()
	flash.BackgroundTransparency = 0.55
	TweenService:Create(flash, TweenInfo.new(0.7), { BackgroundTransparency = 1 }):Play()

	-- 9.5 : ثبات ثم استعادة التحكم
	task.wait(3.4)
	TweenService:Create(title, TweenInfo.new(0.9), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	TweenService:Create(sub, TweenInfo.new(0.9), { TextTransparency = 1 }):Play()
	local cc2 = Lighting:FindFirstChild("CinematicColor")
	if cc2 then
		TweenService:Create(cc2, TweenInfo.new(1.5), { Saturation = 0.12, Contrast = 0.06 }):Play()
	end
	local bloom2 = Lighting:FindFirstChild("CinematicBloom")
	if bloom2 then
		TweenService:Create(bloom2, TweenInfo.new(1.5), { Intensity = 0.8 }):Play()
	end
	task.wait(1.0)
	TweenService:Create(fade, TweenInfo.new(0.8), { BackgroundTransparency = 0 }):Play()
	task.wait(0.9)
	cam.CameraType = Enum.CameraType.Custom
	gui:Destroy()
end)

]]

local sprint = Instance.new("LocalScript")
sprint.Name = "CinematicShow"
sprint.Source = runtime
local sps = StarterPlayer:FindFirstChild("StarterPlayerScripts")
if sps then
	sprint.Parent = sps
end

print("==========================================")
print("CINEMATIC HERO جاهز")
print("• اضغط Play (F5) وشوف المدخل السينمائي")
print("• كل شي داخل Folder: CinematicStage")
print("• الإعدادات في Lighting: CinematicBloom / CinematicColor / CinematicDoF")
print("• لتعديل التوقيت: افتح CinematicShow داخل StarterPlayerScripts")
print("==========================================")
