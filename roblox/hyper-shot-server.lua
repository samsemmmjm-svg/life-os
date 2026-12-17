--!nocheck
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local arena = Workspace:WaitForChild("HyperShot")
local ball = arena:WaitForChild("Ball")
local kickEvent = ReplicatedStorage:WaitForChild("HyperShotKick")

local HOME = Vector3.new(0, 1.8, 0)
local busy = false

local function bezier(a, b, c, t)
	local u = 1 - t
	return a * (u * u) + b * (2 * u * t) + c * (t * t)
end

local function burst(pos)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType.Ball
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = false
	p.Material = Enum.Material.Neon
	p.Color = Color3.fromRGB(255, 200, 70)
	p.Size = Vector3.new(1, 1, 1)
	p.CFrame = CFrame.new(pos)
	p.Parent = arena
	TweenService:Create(p, TweenInfo.new(0.45, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = Vector3.new(18, 18, 18),
		Transparency = 1,
	}):Play()
	task.delay(0.6, function()
		p:Destroy()
	end)
end

local function returnHome(from)
	local t = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		t = math.min(1, t + dt / 0.45)
		ball.CFrame = CFrame.new(from:Lerp(HOME, t))
		if t >= 1 then
			conn:Disconnect()
			busy = false
		end
	end)
end

kickEvent.OnServerEvent:Connect(function(player, netName, point)
	if busy then
		return
	end
	if type(netName) ~= "string" or typeof(point) ~= "Vector3" then
		return
	end
	local net = arena:FindFirstChild(netName)
	if not net or not net:IsA("BasePart") then
		return
	end
	local localPoint = net.CFrame:PointToObjectSpace(point)
	if math.abs(localPoint.X) > net.Size.X * 0.5 then
		return
	end
	if math.abs(localPoint.Y) > net.Size.Y * 0.5 then
		return
	end
	if math.abs(localPoint.Z) > 1.5 then
		return
	end

	busy = true
	local start = ball.Position
	local target = net.CFrame:PointToWorldSpace(Vector3.new(localPoint.X, localPoint.Y, 0))
	local dist = (target - start).Magnitude
	local dir = (target - start).Unit
	local side = Vector3.new(-dir.Z, 0, dir.X)
	local control = (start + target) * 0.5 + Vector3.new(0, dist * 0.3, 0) + side * (dist * 0.12)
	local duration = math.clamp(dist / 55, 0.35, 0.9)
	local t = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		t = math.min(1, t + dt / duration)
		ball.CFrame = CFrame.new(bezier(start, control, target, t)) * CFrame.Angles(t * 10, t * 5, 0)
		if t >= 1 then
			conn:Disconnect()
			burst(target)
			local ls = player:FindFirstChild("leaderstats")
			local goals = ls and ls:FindFirstChild("Goals")
			if goals then
				goals.Value = goals.Value + 1
			end
			task.delay(0.9, function()
				returnHome(ball.Position)
			end)
		end
	end)
end)

local function setupPlayer(player)
	if not player:FindFirstChild("leaderstats") then
		local ls = Instance.new("Folder")
		ls.Name = "leaderstats"
		ls.Parent = player
		local goals = Instance.new("IntValue")
		goals.Name = "Goals"
		goals.Value = 0
		goals.Parent = ls
	end
	player.CharacterAdded:Connect(function(char)
		task.wait(0.3)
		local hrp = char:FindFirstChild("HumanoidRootPart")
		if hrp then
			hrp.CFrame = CFrame.lookAt(hrp.Position, Vector3.new(0, hrp.Position.Y, 0))
		end
	end)
end

Players.PlayerAdded:Connect(setupPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end
